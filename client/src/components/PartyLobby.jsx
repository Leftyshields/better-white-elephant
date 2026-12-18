/**
 * Party Lobby Component
 */
import { useState, useEffect, useId } from 'react';
import { CheckCircleIcon } from '@heroicons/react/24/solid';
import { useAuth } from '../hooks/useAuth.js';
import { useParty } from '../hooks/useParty.js';
import { lobbyGiftPotCount } from '../utils/giftPotCount.js';
import { seatGiftLink, seatGiftUnlink, seatGiftReconcileFields } from '../utils/seatGift.js';
import { Button } from './ui/Button.jsx';
import { Input } from './ui/Input.jsx';
import { Modal } from './ui/Modal.jsx';
import { scrapeGiftUrl, apiRequest } from '../utils/api.js';
import { postSendPartyInvite } from '../utils/sendPartyInvite.js';
import { PartyManagement } from './PartyManagement.jsx';
import { GiftCard } from './GiftCard.jsx';
import {
  trackSubmitGift,
  trackStartGame,
  trackInviteSent,
  trackParticipantJoin,
  trackParticipantRemovedPregame,
  trackError,
  trackGameAbandoned,
  minutesVsScheduled,
} from '../utils/analytics.js';
import { SimulationControls } from './dev/SimulationControls.jsx';
import { useGameSocket } from '../hooks/useGameSocket.js';
import {
  collection,
  doc,
  setDoc,
  updateDoc,
  getDoc,
  deleteDoc,
  query,
  where,
  getDocs,
  writeBatch,
} from 'firebase/firestore';
import { db } from '../utils/firebase.js';
import { filterVisiblePendingInvites, canResendPartyInvite } from '../utils/pendingInvites.js';
import { getStartGameFailureMessage, START_GAME_GENERIC_ERROR } from '../utils/startGameResponse.js';
import { removeParticipantSeat } from '../utils/partyInvite.js';
import {
  effectiveGameRoomBatchStatus,
  gameRoomNameStates,
  participantNeedsBatchName,
} from '../utils/seatDisplayName.js';
import { GAME_USER_COPY } from '../utils/gameUserCopy.js';
import { isValidPublicHostDisplayName } from '../../../server/lib/display-names.js';
import { PlayerName } from './PlayerName.jsx';
import { userSignedInWithGoogle } from '../utils/partyInviteCopy.js';
import { usePartyShareInvite } from '../hooks/usePartyShareInvite.js';
import { PartyShareModal } from './PartyShareModal.jsx';
import { PartySetupInviteShare } from './PartySetupInviteShare.jsx';
import { GuestJoinCard } from './GuestJoinCard.jsx';
import { hostFirstNameFromParty } from './PartyInviteLanding.jsx';
import { committedLobbyGuests, isPendingLobbySeat } from '../utils/lobbyParticipants.js';

export function PartyLobby({ partyId, onStartGame }) {
  const { user } = useAuth();
  const { party, participants, pendingInvites, gifts, loading } = useParty(partyId, user?.uid ?? null);
  const { socket } = useGameSocket(partyId); // Get socket for simulation controls
  const [giftUrl, setGiftUrl] = useState('');
  const [scraping, setScraping] = useState(false);
  const [showManualEntry, setShowManualEntry] = useState(false);
  const [manualTitle, setManualTitle] = useState('');
  const [manualImageUrl, setManualImageUrl] = useState('');
  const [manualPrice, setManualPrice] = useState('');
  const [pastedImage, setPastedImage] = useState(null);
  const [showInviteModal, setShowInviteModal] = useState(false);
  const [showShareModal, setShowShareModal] = useState(false);
  const [inviteEmail, setInviteEmail] = useState('');
  const [userNames, setUserNames] = useState({});
  const [userNamesStatus, setUserNamesStatus] = useState('idle');
  const [userNamesSettledKey, setUserNamesSettledKey] = useState('');
  const [userIsBot, setUserIsBot] = useState({});
  const [newPersonName, setNewPersonName] = useState('');
  const [newPersonEmail, setNewPersonEmail] = useState('');
  const [addingPerson, setAddingPerson] = useState(false);
  const [showAddPeople, setShowAddPeople] = useState(false);
  const [removeTarget, setRemoveTarget] = useState(null);
  const [removingPerson, setRemovingPerson] = useState(false);
  const [maxSteals, setMaxSteals] = useState(party?.config?.maxSteals ?? '');
  const [returnToStart, setReturnToStart] = useState(party?.config?.returnToStart ?? false);
  const [priceLimit, setPriceLimit] = useState(party?.config?.priceLimit ?? '');
  const [editingRules, setEditingRules] = useState(false);
  const [savingRules, setSavingRules] = useState(false);
  const [openStep, setOpenStep] = useState(null); // Track which step is open
  const addPersonNameInputId = useId();
  const isAdmin = !!user && !!party && party.adminId === user.uid;
  const isGoogleHost = isAdmin && userSignedInWithGoogle(user);
  const shareInvite = usePartyShareInvite({
    partyId,
    enabled: isAdmin && party?.status === 'LOBBY',
  });
  const currentParticipant = participants.find((p) => p.id === user?.uid);
  const userGift = gifts.find((g) => g.submitterId === user?.uid);
  const potCount = lobbyGiftPotCount(participants);

  // G26: older seats (and writes from older tabs) may lack the hasGift link. Once my own gift has
  // loaded, fix my seat only; rules accept the write only if it matches my real gift.
  const seatGiftFix =
    !loading && party?.status === 'LOBBY' ? seatGiftReconcileFields(currentParticipant, userGift) : null;
  const seatGiftFixKey = seatGiftFix ? `${seatGiftFix.hasGift}|${userGift?.id ?? ''}` : null;
  useEffect(() => {
    if (!seatGiftFixKey || !user?.uid) return;
    updateDoc(doc(db, 'parties', partyId, 'participants', user.uid), {
      ...seatGiftReconcileFields(currentParticipant, userGift),
      updatedAt: new Date(),
    }).catch((error) => console.error('Seat gift link fix failed:', { code: error?.code, name: error?.name }));
    // Runs once per distinct fix; the seat snapshot clears the key when it lands.
  }, [seatGiftFixKey, partyId, user?.uid]);

  // Seat names first (G2). /api/users/batch is a fallback for seats without a valid displayName
  // (and tells us which seats are bots). Until it settles a nameless seat shows the loading
  // skeleton; after it settles with no name it shows "Player". Never a uid fragment.
  const participantIdsKey = participants
    .map((p) => p.id)
    .filter(Boolean)
    .slice()
    .sort()
    .join(',');

  useEffect(() => {
    if (participants.length === 0) {
      setUserNames({});
      return undefined;
    }
    let cancelled = false;
    const key = participantIdsKey;
    setUserNamesStatus('pending');
    (async () => {
      try {
        const userIds = participants.map((p) => p.id);
        const response = await apiRequest('/api/users/batch', {
          method: 'POST',
          body: JSON.stringify({ partyId, userIds }),
        });
        if (cancelled) return;
        if (response.users) {
          setUserNames(response.users);
        }
        if (response.bots) {
          setUserIsBot(response.bots);
        }
        setUserNamesStatus('success');
        setUserNamesSettledKey(key);
      } catch (error) {
        if (cancelled) return;
        console.error('Error fetching user info:', { name: error?.name });
        setUserNamesStatus('failed');
        setUserNamesSettledKey(key);
      }
    })();
    return () => {
      cancelled = true;
    };
    // participantIdsKey is the sorted id list; seat names come from the live participants.
  }, [participantIdsKey, partyId]);

  const rosterBatchStatus = effectiveGameRoomBatchStatus({
    participantIdsKey,
    settledKey: userNamesSettledKey,
    batchStatus: userNamesStatus,
    needingCount: participants.filter(participantNeedsBatchName).length,
    participantCount: participants.length,
  });
  const rosterNameStates = gameRoomNameStates(
    participants,
    userNames,
    rosterBatchStatus,
    GAME_USER_COPY.unnamedPlayer,
  );

  // Update local state when party config changes
  useEffect(() => {
    if (party?.config) {
      setMaxSteals(party.config.maxSteals ?? '');
      setReturnToStart(party.config.returnToStart ?? false);
      setPriceLimit(party.config.priceLimit ?? '');
    }
  }, [party]);

  // Compress image to reduce size for Firestore (max ~700KB to stay under 1MB limit)
  const compressImage = (file, callback) => {
    const reader = new FileReader();
    reader.onload = (event) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        let width = img.width;
        let height = img.height;
        
        // Resize if too large (max 600px on longest side for better compression)
        const maxDimension = 600;
        if (width > maxDimension || height > maxDimension) {
          if (width > height) {
            height = Math.round((height / width) * maxDimension);
            width = maxDimension;
          } else {
            width = Math.round((width / height) * maxDimension);
            height = maxDimension;
          }
        }
        
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, width, height);
        
        // Try different quality levels until we get under 700KB
        const tryCompress = (quality) => {
          const dataUrl = canvas.toDataURL('image/jpeg', quality);
          // More accurate base64 size calculation
          const base64Length = dataUrl.length - (dataUrl.indexOf(',') + 1);
          const sizeInBytes = (base64Length * 3) / 4;
          
          if (sizeInBytes > 700000 && quality > 0.3) {
            // Try lower quality
            return tryCompress(quality - 0.1);
          }
          return dataUrl;
        };
        
        const compressedDataUrl = tryCompress(0.7);
        callback(compressedDataUrl);
      };
      img.onerror = () => {
        // If image fails to load, show error
        alert('Failed to load image. Please try a different image.');
      };
      img.src = event.target?.result;
    };
    reader.readAsDataURL(file);
  };

  const handleSubmitGift = async () => {
    if (!giftUrl.trim()) {
      alert('Please enter a gift URL');
      return;
    }

    // Validate URL format
    try {
      new URL(giftUrl.startsWith('http') ? giftUrl : `https://${giftUrl}`);
    } catch (e) {
      alert('Please enter a valid URL');
      return;
    }

    setScraping(true);
    try {
      // Normalize URL (ensure it has protocol) before sending to API
      const normalizedUrl = giftUrl.startsWith('http') ? giftUrl : `https://${giftUrl}`;
      const { title, image, price, error } = await scrapeGiftUrl(normalizedUrl);

      // Check if scraping returned meaningful data
      if (error || !title || title === 'Gift' || title === 'Untitled Gift' || !image) {
        // Show manual entry form instead of just confirming
        setShowManualEntry(true);
        setManualTitle(title && title !== 'Gift' && title !== 'Untitled Gift' ? title : '');
        setManualImageUrl(image || '');
        setManualPrice(price || '');
        setPastedImage(null);
        setScraping(false);
        return;
      }

      // Check price limit if set
      const partyPriceLimit = party?.config?.priceLimit;
      if (partyPriceLimit && price) {
        // Extract numeric value from price string (handles formats like "$25.99", "25.99", etc.)
        const priceMatch = price.match(/[\d.]+/);
        if (priceMatch) {
          const giftPrice = parseFloat(priceMatch[0]);
          const limit = parseFloat(partyPriceLimit);
          if (giftPrice > limit) {
            const proceed = confirm(
              `This gift is priced at $${price}, which is over the party's $${limit.toFixed(2)} limit. Submit it anyway?`
            );
            if (!proceed) {
              setScraping(false);
              return;
            }
          }
        }
      }

      // Ensure user is a participant BEFORE creating/updating gift
      // This prevents permission errors
      const participantRef = doc(db, 'parties', partyId, 'participants', user.uid);
      const participantDoc = await getDoc(participantRef);
      if (participantDoc.exists()) {
        await updateDoc(participantRef, {
          status: 'GOING',
          updatedAt: new Date(),
        });
      } else {
        await setDoc(participantRef, {
          status: 'GOING',
          turnNumber: null,
          ready: false,
          joinedAt: new Date(),
          updatedAt: new Date(),
        });
      }

      // Create or update gift
      const giftData = {
        partyId,
        submitterId: user.uid,
        url: normalizedUrl,
        title,
        image,
        price,
        isFrozen: false,
        winnerId: null,
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      if (userGift) {
        await updateDoc(doc(db, 'gifts', userGift.id), {
          url: giftData.url,
          title: giftData.title,
          image: giftData.image,
          price: giftData.price,
          updatedAt: giftData.updatedAt,
        });
        console.log('Gift updated successfully');
      } else {
        // Create the gift and mark my seat hasGift in one batch (rules check the link).
        const giftRef = doc(collection(db, 'gifts'));
        const batch = writeBatch(db);
        batch.set(giftRef, giftData);
        batch.update(participantRef, {
          ...seatGiftLink(giftRef.id),
          giftAddedAt: new Date(),
          updatedAt: new Date(),
        });
        await batch.commit();
        console.log('Gift created successfully with ID:', giftRef.id);
      }

      // Track gift submission
      trackSubmitGift(partyId);

      // Clear the form
      setGiftUrl('');
      
      // Auto-advance to next step
      const currentIndex = setupSteps.findIndex(s => s.id === 'gift');
      if (currentIndex < setupSteps.length - 1) {
        setTimeout(() => {
          setOpenStep(setupSteps[currentIndex + 1].id);
        }, 500);
      } else {
        setOpenStep(null);
      }
      
      // Show success message (the UI will update via the real-time listener)
      // Give it a moment for the listener to pick up the change
      setTimeout(() => {
        // Check if gift appears in the list
        const updatedGift = gifts.find((g) => g.submitterId === user.uid);
        if (!updatedGift) {
          console.warn('Gift created but not yet visible in UI - this is normal, it should appear shortly');
        }
      }, 500);
    } catch (error) {
      console.error('Error submitting gift:', error);
      console.error('Error details:', {
        code: error.code,
        message: error.message,
        stack: error.stack
      });
      alert('Failed to submit gift: ' + error.message);
    } finally {
      setScraping(false);
    }
  };

  const handleStartGame = async () => {
    if (!partyId) return;

    // Validate admin has submitted a gift
    if (!userGift) {
      alert('Please submit your gift before starting the game!');
      return;
    }

    // Empty invite-link seats (opened link, never finished) do not block start.
    const goingParticipants = committedLobbyGuests(participants, party?.adminId);
    const allReady = goingParticipants.length > 0 && goingParticipants.every((p) => p.ready === true);

    if (!allReady) {
      alert('Everyone needs to be marked ready before you can start.');
      return;
    }

    try {
      // Use centralized config for server URL
      const isProd = typeof window !== 'undefined' && (window.location.hostname === 'stealorreveal.com' || window.location.hostname === 'www.stealorreveal.com');
      const serverUrl = import.meta.env.VITE_SERVER_URL || (isProd ? `https://api.${window.location.hostname.replace('www.', '')}` : 'http://localhost:3001');
      const response = await fetch(`${serverUrl}/api/game/start`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${await user.getIdToken()}`,
        },
        body: JSON.stringify({ partyId }),
      });

      const data = await response.json();
      const failureMessage = getStartGameFailureMessage(response, data);
      if (failureMessage) {
        trackError('start_game_failed', failureMessage, 'PartyLobby');
        alert(failureMessage);
        return;
      }

      if (data.success) {
        const participantCount = goingParticipants.length;
        const goingSeats = (participants || []).filter((p) => p.status === 'GOING');
        const seatCount = goingSeats.length;
        const seatsWithoutGift = goingSeats.filter((p) => p.hasGift !== true).length;
        const scheduledDelta = minutesVsScheduled(party?.date);
        trackStartGame(partyId, participantCount, {
          seatCount,
          seatsWithoutGift,
          minutesVsScheduled: scheduledDelta == null ? undefined : scheduledDelta,
          priceLimit: party?.config?.priceLimit,
        });
        onStartGame();
      } else {
        const errorMsg = data.error || START_GAME_GENERIC_ERROR;
        trackError('start_game_failed', errorMsg, 'PartyLobby');
        alert(errorMsg);
      }
    } catch (error) {
      console.error('Error starting game:', error);
      trackError('start_game_exception', error.message, 'PartyLobby');
      alert('Failed to start game: ' + error.message);
    }
  };

  const handleSendInvite = async () => {
    if (!inviteEmail.trim()) {
      alert('Please enter an email address');
      return;
    }

    // Basic email validation
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(inviteEmail.trim())) {
      alert('Please enter a valid email address');
      return;
    }

    try {
      const response = await postSendPartyInvite(user, {
        email: inviteEmail.trim(),
        partyId,
      });

      const data = await response.json();

      if (response.ok) {
        trackInviteSent(partyId, 'email', true);
        alert('Invite sent successfully!');
        setShowInviteModal(false);
        setInviteEmail('');
      } else {
        trackInviteSent(partyId, 'email', false);
        // Show more helpful error messages
        let errorMsg = data.error || 'Unknown error';
        if (data.message) {
          errorMsg += ': ' + data.message;
        } else if (data.details?.message) {
          errorMsg += ': ' + data.details.message;
        }
        
        // Special handling for Resend testing mode
        if (data.message?.includes('testing mode') || data.message?.includes('verified email')) {
          errorMsg = `Email service is in testing mode. Only verified emails (like ${user?.email}) can receive invites. The recipient can still join using the share link.`;
        }
        
        alert('Failed to send invite: ' + errorMsg);
      }
    } catch (error) {
      console.error('Error sending invite:', error);
      trackInviteSent(partyId, 'email', false);
      alert("We couldn't send that invite. Share the party link instead, or try the email again in a few minutes.");
    }
  };

  const handleAddPerson = async () => {
    const name = newPersonName.trim();
    if (!name) {
      alert('Enter a name so your guest knows the invite is for them.');
      return;
    }
    if (!newPersonEmail.trim() || !newPersonEmail.includes('@')) {
      alert('Please enter a valid email address');
      return;
    }

    setAddingPerson(true);
    const emailLower = newPersonEmail.trim().toLowerCase();
    const inviteId = emailLower.replace(/[^a-z0-9]/g, '_');

    try {
      // Add/update them directly as GOING status
      await setDoc(
        doc(db, 'parties', partyId, 'pendingInvites', inviteId),
        {
          email: emailLower,
          name: name,
          status: 'GOING',
          addedAt: new Date(),
          updatedAt: new Date(),
        },
        { merge: true }
      );

      // Try to send email and provide feedback
      try {
        const emailResponse = await postSendPartyInvite(user, {
          email: emailLower,
          partyId,
        });

        if (emailResponse.ok) {
          trackInviteSent(partyId, 'email', true);
          // Update invite status to show email was sent
          await updateDoc(
            doc(db, 'parties', partyId, 'pendingInvites', inviteId),
            {
              status: 'SENT',
              sentAt: new Date(),
              updatedAt: new Date(),
            }
          );
          console.log(`✅ Invite email sent to ${emailLower}`);
        } else {
          trackInviteSent(partyId, 'email', false);
          // Mark that email failed but person was added
          await updateDoc(
            doc(db, 'parties', partyId, 'pendingInvites', inviteId),
            {
              emailFailed: true,
              updatedAt: new Date(),
            }
          );
          console.warn(`⚠️ Email sending failed for ${emailLower}, but person was added`);
        }
      } catch (emailError) {
        trackInviteSent(partyId, 'email', false);
        // Mark email as failed but person was still added
        try {
          await updateDoc(
            doc(db, 'parties', partyId, 'pendingInvites', inviteId),
            {
              emailFailed: true,
              updatedAt: new Date(),
            }
          );
        } catch (updateError) {
          console.error('Failed to update invite status:', updateError);
        }
        console.warn('Email sending failed, but person added:', emailError);
      }

      setNewPersonName('');
      setNewPersonEmail('');
      requestAnimationFrame(() => {
        document.getElementById(addPersonNameInputId)?.focus();
      });
    } catch (error) {
      console.error('Error adding person:', error);
      alert('Failed to add person: ' + error.message);
    } finally {
      setAddingPerson(false);
    }
  };

  const openRemoveParticipant = (participantId) => {
    if (participantId === party?.adminId) {
      alert('You cannot remove yourself as the host.');
      return;
    }
    const nameState = rosterNameStates[participantId];
    const label = nameState?.status === 'ready' && nameState.name?.trim()
      ? nameState.name.trim()
      : 'this participant';
    const hasGift = gifts.some((gift) => gift.submitterId === participantId);
    setRemoveTarget({
      type: 'participant',
      id: participantId,
      title: `Remove ${label}?`,
      body: hasGift
        ? "They lose their seat and the gift they added. You can't undo this."
        : "They lose their seat. You can't undo this.",
    });
  };

  const openRemovePendingInvite = (inviteId) => {
    const invite = pendingInvites.find((item) => item.id === inviteId);
    const label = invite?.name?.trim() || invite?.email?.trim() || 'this person';
    setRemoveTarget({
      type: 'invite',
      id: inviteId,
      title: `Remove ${label}?`,
      body: "They come off the invite list. You can't undo this.",
    });
  };

  const confirmRemovePerson = async () => {
    if (!removeTarget || removingPerson) return;
    setRemovingPerson(true);
    try {
      if (removeTarget.type === 'participant') {
        const removedId = removeTarget.id;
        const removedParticipant = participants.find((p) => p.id === removedId);
        const hadGiftBeforeRemoval =
          removedParticipant?.hasGift === true ||
          gifts.some((gift) => gift.submitterId === removedId);
        const hadDisplayName = isValidPublicHostDisplayName(removedParticipant?.displayName);
        await removeParticipantSeat(db, party, removedId);
        const giftsSnapshot = await getDocs(
          query(
            collection(db, 'gifts'),
            where('partyId', '==', partyId),
            where('submitterId', '==', removedId)
          )
        );
        for (const giftDoc of giftsSnapshot.docs) {
          await deleteDoc(doc(db, 'gifts', giftDoc.id));
        }
        if (party?.status === 'LOBBY') {
          try {
            trackParticipantRemovedPregame(partyId, {
              hadDisplayName,
              hadGift: hadGiftBeforeRemoval,
            });
          } catch (analyticsError) {
            console.error('Pregame removal analytics failed:', analyticsError);
          }
        }
      } else {
        await deleteDoc(doc(db, 'parties', partyId, 'pendingInvites', removeTarget.id));
      }
      setRemoveTarget(null);
    } catch (error) {
      console.error('Error removing person:', error);
      alert(removeTarget.type === 'participant'
        ? 'Failed to remove participant: ' + error.message
        : 'Failed to remove: ' + error.message);
    } finally {
      setRemovingPerson(false);
    }
  };

  const handleUpdateRules = async () => {
    // Validate maxSteals is required
    if (!maxSteals || parseInt(maxSteals) < 1) {
      alert('Max Steals is required and must be at least 1');
      return;
    }
    
    setSavingRules(true);
    try {
      await updateDoc(doc(db, 'parties', partyId), {
        config: {
          maxSteals: parseInt(maxSteals),
          returnToStart: returnToStart,
          priceLimit: priceLimit ? parseFloat(priceLimit) : null,
        },
        updatedAt: new Date(),
      });
      setEditingRules(false);
      // Auto-advance to next step
      const currentIndex = setupSteps.findIndex(s => s.id === 'rules');
      if (currentIndex < setupSteps.length - 1) {
        setOpenStep(setupSteps[currentIndex + 1].id);
      } else {
        setOpenStep(null);
      }
    } catch (error) {
      console.error('Error updating rules:', error);
      alert('Failed to update game rules: ' + error.message);
    } finally {
      setSavingRules(false);
    }
  };

  // Calculate setup progress (must be before early returns to maintain hook order)
  const setupSteps = isAdmin ? [
    { id: 'rules', label: 'Set game rules', completed: (() => {
      // Rules are complete if maxSteals is set (required field)
      return !!(party?.config?.maxSteals);
    })() },
    { id: 'participants', label: 'Add participants', completed: (() => {
      const displayedInvites = filterVisiblePendingInvites(pendingInvites, participants);
      return participants.length + displayedInvites.length >= 2;
    })() },
    { id: 'gift', label: 'Submit your gift', completed: !!userGift },
    { id: 'ready', label: 'All participants ready', completed: (() => {
      const nonAdminParticipants = committedLobbyGuests(participants, party?.adminId);
      return nonAdminParticipants.length > 0 && nonAdminParticipants.every((p) => p.ready === true);
    })() },
  ] : [];

  const completedSteps = setupSteps.filter(s => s.completed).length;
  const totalSteps = setupSteps.length;
  const progressPercentage = totalSteps ? (completedSteps / totalSteps) * 100 : 0;

  // Auto-open first incomplete step, or keep current open step
  useEffect(() => {
    if (openStep === null) {
      const firstIncomplete = setupSteps.findIndex(s => !s.completed);
      if (firstIncomplete !== -1) {
        setOpenStep(setupSteps[firstIncomplete].id);
      }
    }
  }, [setupSteps, openStep]);

  // Debug logging
  console.log('PartyLobby render:', {
    partyId,
    hasParty: !!party,
    partyStatus: party?.status,
    loading,
    hasUser: !!user,
    participantsCount: participants?.length,
    giftsCount: gifts?.length
  });

  if (loading) {
    console.log('PartyLobby: Still loading');
    return <div className="p-8 text-center text-white">Loading party lobby...</div>;
  }

  if (!party) {
    console.log('PartyLobby: No party found');
    return <div className="p-8 text-center text-white">Party not found</div>;
  }

  console.log('PartyLobby: Rendering content');
  return (
    <div className="max-w-5xl mx-auto px-6 pb-6 pt-2 space-y-6">
      {/* Guests: one-screen join card (batch 2 item 4), the only guest ready control.
          First on the page so it sits where the invite landing showed it (no jump after the seat lands). */}
      {!isAdmin && party.status === 'LOBBY' && (
        <GuestJoinCard
          partyId={partyId}
          partyTitle={party.title || 'White Elephant Party'}
          hostFirstName={hostFirstNameFromParty(party)}
          user={user}
          participant={currentParticipant}
          gift={userGift}
          seated={!!currentParticipant}
          terminalMessage={null}
        />
      )}

      {/* Host lobby chrome. Guests in LOBBY only see the join card (it already names the party). */}
      {(isAdmin || party.status !== 'LOBBY') && (
        <>
          <div className="w-full max-w-md mx-auto flex items-start justify-between gap-3 px-1">
            <div className="min-w-0">
              {party.title && (
                <h1 className="text-xl sm:text-2xl font-bold text-white break-words">{party.title}</h1>
              )}
              <p className="text-sm text-slate-300">
                {party.date?.toDate?.().toLocaleDateString('en-US', {
                  weekday: 'long',
                  year: 'numeric',
                  month: 'long',
                  day: 'numeric',
                }) || 'No date set'}
              </p>
            </div>
            {isAdmin && (
              <PartyManagement party={party} />
            )}
          </div>

          <div className="w-full max-w-md mx-auto bg-slate-900/80 backdrop-blur-xl border border-white/10 shadow-2xl rounded-2xl p-4 sm:p-6 text-center space-y-3">
            <div className="flex justify-center items-center flex-wrap gap-4 min-h-12">
              {potCount > 0 ? (
                Array.from({ length: potCount }, (_, index) => (
                  <span
                    key={index}
                    className="text-4xl drop-shadow-lg"
                    aria-hidden="true"
                  >
                    🎁
                  </span>
                ))
              ) : (
                <p className="text-slate-400 text-sm py-2">Waiting for gifts…</p>
              )}
            </div>
            <p className="text-base font-semibold text-white">
              {potCount} gift{potCount !== 1 ? 's' : ''} submitted
            </p>
          </div>
        </>
      )}

      {/* Host setup — same card chrome as the guest Hiya-pal join card */}
      {isAdmin && (
      <div className="w-full max-w-md mx-auto bg-slate-900/80 backdrop-blur-xl border border-white/10 shadow-2xl rounded-2xl overflow-hidden">
        <div className="p-4 sm:p-6 border-b border-white/5 space-y-1">
          <h2 className="text-xl sm:text-2xl font-bold text-white break-words">
            {party.title ? `Hiya host, ${party.title} awaits` : 'Hiya host, your party awaits'}
          </h2>
          <p className="text-sm text-slate-300">
            {completedSteps === totalSteps
              ? "You're set. Start when you're ready."
              : `${completedSteps} of ${totalSteps} steps left — tap a step to finish it.`}
          </p>
          <div className="flex items-center gap-3 pt-2">
            <div className="flex-1 bg-slate-800/50 rounded-full h-2 overflow-hidden">
              <div
                className="bg-gradient-to-r from-indigo-500 to-purple-500 h-full transition-all duration-500 rounded-full"
                style={{ width: `${progressPercentage}%` }}
              />
            </div>
            <span className="text-xs font-medium text-slate-400 tabular-nums">
              {completedSteps}/{totalSteps}
            </span>
          </div>
        </div>
        
        <div className="divide-y divide-white/5">
          {setupSteps.map((step, index) => {
            const isOpen = openStep === step.id;
            const stepContent = (() => {
              switch (step.id) {
                case 'rules':
                  if (!isAdmin) return null;
                  return (
                    <div className="p-6">
                      {editingRules ? (
                        <div className="space-y-4">
                          <Input
                            type="number"
                            label="Max Steals *"
                            value={maxSteals}
                            onChange={(e) => setMaxSteals(e.target.value)}
                            min="1"
                            placeholder="e.g., 3"
                          />
                          <Input
                            type="number"
                            label="Price Limit (optional)"
                            placeholder="e.g., 25.00"
                            value={priceLimit}
                            onChange={(e) => setPriceLimit(e.target.value)}
                            min="0"
                            step="0.01"
                          />
                          <p className="text-xs text-slate-400">
                            Set a maximum price for gifts. Participants will see a warning if their gift exceeds this limit.
                          </p>
                          <div className="flex items-center gap-2">
                            <input
                              type="checkbox"
                              id="returnToStart"
                              checked={returnToStart}
                              onChange={(e) => setReturnToStart(e.target.checked)}
                              className="w-4 h-4 text-purple-500 border-slate-600 rounded focus:ring-purple-500 bg-slate-800"
                            />
                            <label htmlFor="returnToStart" className="text-sm text-slate-300">
                              Enable Boomerang Rule (reverse turn order after last player)
                            </label>
                          </div>
                          <div className="flex gap-2">
                            <Button 
                              onClick={handleUpdateRules} 
                              disabled={savingRules}
                            >
                              {savingRules ? 'Saving...' : 'Save Rules'}
                            </Button>
                            <Button 
                              variant="secondary" 
                              onClick={() => {
                                setEditingRules(false);
                                setMaxSteals(party?.config?.maxSteals ?? '');
                                setReturnToStart(party?.config?.returnToStart ?? false);
                                setPriceLimit(party?.config?.priceLimit ?? '');
                              }}
                            >
                              Cancel
                            </Button>
                          </div>
                        </div>
                      ) : (
                        <div className="space-y-3">
                          <div className="flex items-center justify-between p-3 bg-slate-800/50 rounded-lg">
                            <span className="text-slate-300 font-medium">Max Steals:</span>
                            <span className="text-white font-semibold">
                              {party?.config?.maxSteals ? party.config.maxSteals : 'Not set'}
                            </span>
                          </div>
                          <div className="flex items-center justify-between p-3 bg-slate-800/50 rounded-lg">
                            <span className="text-slate-300 font-medium">Price Limit:</span>
                            <span className="text-white font-semibold">
                              {party?.config?.priceLimit ? `$${parseFloat(party.config.priceLimit).toFixed(2)}` : 'Not set'}
                            </span>
                          </div>
                          <div className="flex items-center justify-between p-3 bg-slate-800/50 rounded-lg">
                            <span className="text-slate-300 font-medium">Boomerang Rule:</span>
                            <span className={`font-semibold ${party?.config?.returnToStart ? 'text-green-400' : 'text-slate-400'}`}>
                              {party?.config?.returnToStart ? 'Enabled' : 'Disabled'}
                            </span>
                          </div>
                          {step.completed && (
                            <Button
                              variant="secondary"
                              onClick={() => {
                                setEditingRules(true);
                                setOpenStep(step.id);
                              }}
                              className="w-full sm:w-auto"
                            >
                              Edit Rules
                            </Button>
                          )}
                        </div>
                      )}
                    </div>
                  );
                case 'participants': {
                  if (!isAdmin) return null;
                  const displayedInvites = filterVisiblePendingInvites(pendingInvites, participants);
                  const rosterCount = participants.length + displayedInvites.length;
                  return (
                    <div className="p-6 space-y-5">
                      {rosterCount < 2 && (
                        <p className="text-sm text-slate-300">
                          You need at least 2 players to start. You have {rosterCount}.
                        </p>
                      )}

                      <PartySetupInviteShare
                        partyId={partyId}
                        invite={shareInvite.invite}
                        loadFailed={shareInvite.loadFailed}
                        link={shareInvite.link}
                      />

                      <div>
                        {!showAddPeople ? (
                          <Button
                            variant="secondary"
                            onClick={() => setShowAddPeople(true)}
                            className="w-full"
                          >
                            Invite guest via email
                          </Button>
                        ) : (
                          <div className="space-y-3">
                            <Input
                              id={addPersonNameInputId}
                              type="text"
                              label="Name"
                              required
                              placeholder="John Doe"
                              value={newPersonName}
                              onChange={(e) => setNewPersonName(e.target.value)}
                            />
                            <div className="flex items-end gap-2">
                              <Input
                                type="email"
                                label="Email"
                                placeholder="friend@example.com"
                                value={newPersonEmail}
                                onChange={(e) => setNewPersonEmail(e.target.value)}
                                className="flex-1"
                              />
                              <div className="flex gap-2 mb-4">
                                <Button
                                  onClick={handleAddPerson}
                                  disabled={!newPersonName.trim() || !newPersonEmail.trim() || !newPersonEmail.includes('@') || addingPerson}
                                >
                                  {addingPerson ? 'Sending...' : 'Send invite'}
                                </Button>
                                <Button
                                  variant="secondary"
                                  onClick={() => {
                                    setShowAddPeople(false);
                                    setNewPersonName('');
                                    setNewPersonEmail('');
                                  }}
                                >
                                  Cancel
                                </Button>
                              </div>
                            </div>
                            <p className="text-xs text-slate-400">
                              We&apos;ll email this guest a link to join.
                            </p>
                          </div>
                        )}
                      </div>

                      <div className="space-y-3 border-t border-white/10 pt-4">
                        <h3 className="text-sm font-medium text-white">Who&apos;s in</h3>
                      <div className="space-y-2 max-h-64 overflow-y-auto">
                        {participants.map((participant) => {
                          const isYou = participant.id === user?.uid;
                          const isAdminParticipant = participant.id === party?.adminId;
                          const isBot = userIsBot[participant.id] || participant.id.startsWith('bot_');
                          const nameState = isYou
                            ? { status: 'ready', name: 'You (Host)' }
                            : rosterNameStates[participant.id];
                          return (
                            <div
                              key={participant.id}
                              className={`flex items-center justify-between gap-2 min-w-0 p-3 rounded-lg ${
                                isBot ? 'bg-purple-900/30 border border-purple-500/30' : 'bg-slate-800/50'
                              }`}
                            >
                              <div className="min-w-0 flex-1 flex items-center gap-2">
                                <PlayerName
                                  nameState={nameState}
                                  id={participant.id}
                                  className="flex-1 text-white font-medium"
                                />
                                {isBot && (
                                  <span className="shrink-0 text-xs bg-purple-500/20 text-purple-300 px-2 py-0.5 rounded border border-purple-500/30">
                                    🤖 Bot
                                  </span>
                                )}
                              </div>
                              <div className="shrink-0 flex items-center">
                                {!isAdminParticipant && (
                                  <button
                                    type="button"
                                    onClick={() => openRemoveParticipant(participant.id)}
                                    className="text-sm text-red-300 hover:text-red-200 px-2 py-1 rounded-md focus:outline-none focus-visible:ring-2 focus-visible:ring-red-400"
                                  >
                                    Remove
                                  </button>
                                )}
                              </div>
                            </div>
                          );
                        })}
                        {filterVisiblePendingInvites(pendingInvites, participants)
                          .map((invite) => (
                            <div
                              key={invite.id}
                              className="flex items-center justify-between p-3 bg-slate-800/50 rounded-lg"
                            >
                              <div className="flex items-center gap-3">
                                <div>
                                  {invite.name && (
                                    <span className="text-white font-medium">{invite.name}</span>
                                  )}
                                  {invite.email && (
                                    <span className={`${invite.name ? 'text-xs text-slate-400 ml-1' : 'text-white font-medium'}`}>
                                      {invite.name ? `(${invite.email})` : invite.email}
                                    </span>
                                  )}
                                </div>
                                {invite.emailFailed && (
                                  <span className="text-xs text-orange-600 ml-2">Email failed</span>
                                )}
                                {invite.status === 'SENT' && !invite.emailFailed && (
                                  <span className="text-xs text-green-500 ml-2">✓ Email sent</span>
                                )}
                              </div>
                              <div className="flex items-center gap-2">
                                {canResendPartyInvite(invite, participants) && (
                                  <Button
                                    variant="secondary"
                                    onClick={async () => {
                                      try {
                                        const response = await postSendPartyInvite(user, {
                                          email: invite.email,
                                          partyId,
                                        });
                                        
                                        const data = await response.json();
                                        
                                        if (response.ok) {
                                          trackInviteSent(partyId, 'email', true);
                                          await updateDoc(
                                            doc(db, 'parties', partyId, 'pendingInvites', invite.id),
                                            { status: 'SENT', sentAt: new Date(), emailFailed: false, updatedAt: new Date() }
                                          );
                                          alert('Invite sent successfully!');
                                        } else {
                                          trackInviteSent(partyId, 'email', false);
                                          // Show detailed error message
                                          let errorMsg = data.message || data.error || 'Failed to send invite';
                                          
                                          // Check if it's a Resend testing mode limitation
                                          if (data.message?.includes('testing mode') || data.message?.includes('verified email')) {
                                            errorMsg = `Email service is in testing mode. Only verified emails can receive invites. ${invite.email} can still join using the share link.`;
                                          }
                                          
                                          alert(errorMsg);
                                          
                                          // Mark as failed if it's a real error (not just testing mode)
                                          if (response.status !== 403) {
                                            await updateDoc(
                                              doc(db, 'parties', partyId, 'pendingInvites', invite.id),
                                              { emailFailed: true, updatedAt: new Date() }
                                            );
                                          }
                                        }
                                      } catch (error) {
                                        console.error('Error resending invite:', error);
                                        trackInviteSent(partyId, 'email', false);
                                        alert(`Failed to send invite: ${error.message}. They can still use the share link.`);
                                        try {
                                          await updateDoc(
                                            doc(db, 'parties', partyId, 'pendingInvites', invite.id),
                                            { emailFailed: true, updatedAt: new Date() }
                                          );
                                        } catch (updateError) {
                                          console.error('Failed to update invite status:', updateError);
                                        }
                                      }
                                    }}
                                    className="text-xs px-2 py-1"
                                  >
                                    Resend Email
                                  </Button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => openRemovePendingInvite(invite.id)}
                                  className="text-sm text-red-300 hover:text-red-200 px-2 py-1 rounded-md focus:outline-none focus-visible:ring-2 focus-visible:ring-red-400"
                                >
                                  Remove
                                </button>
                              </div>
                            </div>
                          ))}
                      </div>
                      
                      {participants.length === 0 && displayedInvites.length === 0 && (
                        <p className="text-slate-400 text-center py-4">No guests yet.</p>
                      )}
                      </div>
                    </div>
                  );
                }
                case 'gift':
                  return (
                    <div className="p-6">
                      {!userGift ? (
                        <div className="space-y-4">
                          {!showManualEntry ? (
                            <>
                              <p className="text-slate-300">
                                Enter a URL to your gift. We'll automatically extract the title and image from the page.
                              </p>
                              <div className="flex gap-4">
                                <div className="flex-1">
                                  <input
              type="url"
              placeholder="https://example.com/gift"
              value={giftUrl}
              onChange={(e) => setGiftUrl(e.target.value)}
                                    onKeyPress={(e) => {
                                      if (e.key === 'Enter' && !scraping && giftUrl.trim()) {
                                        handleSubmitGift();
                                      }
                                    }}
                                    className="w-full px-3 py-2 bg-slate-950/50 border border-slate-700 rounded-md shadow-sm focus:outline-none focus:ring-purple-500 focus:border-purple-500 text-white placeholder:text-slate-500"
            />
                                </div>
                                <Button onClick={handleSubmitGift} disabled={scraping || !giftUrl.trim()} className="px-6">
              {scraping ? 'Processing...' : 'Submit Gift'}
            </Button>
          </div>
                              <div className="flex items-center gap-2">
                                <p className="text-sm text-slate-400">
                                  💡 Tip: Use any product page URL from Amazon, Etsy, or other online stores
                                </p>
                                <span className="text-slate-500">•</span>
                                <button
                                  type="button"
                                  onClick={() => setShowManualEntry(true)}
                                  className="text-sm text-purple-400 hover:text-purple-300 hover:underline"
                                >
                                  Or enter details manually
                                </button>
                              </div>
                            </>
                          ) : (
                            <div 
                              className="space-y-4"
                              onPaste={(e) => {
                                const items = e.clipboardData?.items;
                                if (items) {
                                  for (let i = 0; i < items.length; i++) {
                                    if (items[i].type.indexOf('image') !== -1) {
                                      const blob = items[i].getAsFile();
                                      compressImage(blob, (compressedDataUrl) => {
                                        setPastedImage(compressedDataUrl);
                                        setManualImageUrl('');
                                      });
                                      e.preventDefault();
                                      break;
                                    }
                                  }
                                }
                              }}
                            >
                              <div className="flex items-center justify-between">
                                <p className="text-slate-300">
                                  Enter your gift details manually. Some sites block automatic extraction.
                                </p>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setShowManualEntry(false);
                                    setManualTitle('');
                                    setManualImageUrl('');
                                    setManualPrice('');
                                    setPastedImage(null);
                                  }}
                                  className="text-sm text-purple-400 hover:text-purple-300 hover:underline"
                                >
                                  Try URL again
                                </button>
                              </div>
                              <Input
                                type="url"
                                label="Gift URL"
                                placeholder="https://example.com/gift"
                                value={giftUrl}
                                onChange={(e) => setGiftUrl(e.target.value)}
                                required
                                className="bg-slate-950/50 border-slate-700 text-white placeholder:text-slate-500 focus:border-purple-500"
                              />
                              <div className="grid grid-cols-2 gap-4">
                                <Input
                                  type="text"
                                  label="Gift Title"
                                  placeholder="e.g., Wireless Headphones"
                                  value={manualTitle}
                                  onChange={(e) => setManualTitle(e.target.value)}
                                  required
                                  className="bg-slate-950/50 border-slate-700 text-white placeholder:text-slate-500 focus:border-purple-500"
                                />
                                <Input
                                  type="text"
                                  label="Price (optional)"
                                  placeholder="e.g., $25.99"
                                  value={manualPrice}
                                  onChange={(e) => setManualPrice(e.target.value)}
                                  className="bg-slate-950/50 border-slate-700 text-white placeholder:text-slate-500 focus:border-purple-500"
                                />
                              </div>
                              <div className="space-y-2">
                                <label className="block text-sm font-medium text-slate-300">
                                  Image (optional)
                                </label>
                                <div className="flex gap-2">
                                  <Input
                                    type="url"
                                    placeholder="https://example.com/image.jpg"
                                    value={manualImageUrl}
                                    onChange={(e) => {
                                      setManualImageUrl(e.target.value);
                                      setPastedImage(null);
                                    }}
                                    className="flex-1 bg-slate-950/50 border-slate-700 text-white placeholder:text-slate-500 focus:border-purple-500"
                                  />
                                  <span className="text-slate-500 self-center">or</span>
                                  <label className="px-4 py-2 border border-slate-700 rounded-md cursor-pointer hover:bg-slate-800/50 text-sm text-slate-300 whitespace-nowrap">
                                    📋 Paste Image
                                    <input
                                      type="file"
                                      accept="image/*"
                                      className="hidden"
                                      onChange={(e) => {
                                        const file = e.target.files?.[0];
                                        if (file) {
                                          compressImage(file, (compressedDataUrl) => {
                                            setPastedImage(compressedDataUrl);
                                            setManualImageUrl('');
                                          });
                                        }
                                      }}
                                    />
                                  </label>
                                </div>
                                {pastedImage && (
                                  <div className="relative">
                                    <img
                                      src={pastedImage}
                                      alt="Pasted gift image"
                                      className="w-32 h-32 object-cover rounded-lg border border-slate-700"
                                    />
                                    <button
                                      type="button"
                                      onClick={() => setPastedImage(null)}
                                      className="absolute -top-2 -right-2 bg-red-500 text-white rounded-full w-6 h-6 flex items-center justify-center text-xs hover:bg-red-600"
                                    >
                                      ×
                                    </button>
        </div>
      )}
                                <p className="text-xs text-slate-400">
                                  Paste an image from your clipboard or enter an image URL
                                </p>
                              </div>
                              <div className="flex gap-2">
            <Button
              onClick={async () => {
                                    if (!giftUrl.trim() || !manualTitle.trim()) {
                                      alert('Please enter a URL and title');
                                      return;
                                    }
                                    
                                    setScraping(true);
                                    try {
                                      const normalizedUrl = giftUrl.startsWith('http') ? giftUrl : `https://${giftUrl}`;
                                      
                                      // Check price limit if set
                                      const partyPriceLimit = party?.config?.priceLimit;
                                      if (partyPriceLimit && manualPrice) {
                                        const priceMatch = manualPrice.match(/[\d.]+/);
                                        if (priceMatch) {
                                          const giftPrice = parseFloat(priceMatch[0]);
                                          const limit = parseFloat(partyPriceLimit);
                                          if (giftPrice > limit) {
                                            const proceed = confirm(
                                              `This gift is priced at $${manualPrice}, which is over the party's $${limit.toFixed(2)} limit. Submit it anyway?`
                                            );
                                            if (!proceed) {
                                              setScraping(false);
                                              return;
                                            }
                                          }
                                        }
                                      }

                                      // Ensure user is a participant BEFORE creating/updating gift
                    const participantRef = doc(db, 'parties', partyId, 'participants', user.uid);
                                      const participantDoc = await getDoc(participantRef);
                                      if (participantDoc.exists()) {
                    await updateDoc(participantRef, {
                                          status: 'GOING',
                      updatedAt: new Date(),
                    });
                                      } else {
                                        await setDoc(participantRef, {
                                          status: 'GOING',
                                          turnNumber: null,
                                          ready: false,
                                          joinedAt: new Date(),
                                          updatedAt: new Date(),
                                        });
                                      }

                                      const giftData = {
                                        partyId,
                                        submitterId: user.uid,
                                        url: normalizedUrl,
                                        title: manualTitle.trim(),
                                        image: pastedImage || manualImageUrl.trim() || null,
                                        price: manualPrice.trim() || null,
                                        isFrozen: false,
                                        winnerId: null,
                                        createdAt: new Date(),
                                        updatedAt: new Date(),
                                      };

                                      if (userGift) {
                                        await updateDoc(doc(db, 'gifts', userGift.id), {
                                          url: giftData.url,
                                          title: giftData.title,
                                          image: giftData.image,
                                          price: giftData.price,
                                          updatedAt: giftData.updatedAt,
                                        });
                                      } else {
                                        const giftRef = doc(collection(db, 'gifts'));
                                        const batch = writeBatch(db);
                                        batch.set(giftRef, giftData);
                                        batch.update(participantRef, {
          ...seatGiftLink(giftRef.id),
          giftAddedAt: new Date(),
          updatedAt: new Date(),
        });
                                        await batch.commit();
                                      }

                                      // Clear the form
                                      setGiftUrl('');
                                      setManualTitle('');
                                      setManualImageUrl('');
                                      setManualPrice('');
                                      setPastedImage(null);
                                      setShowManualEntry(false);
                                      
                                      // Auto-advance to next step
                                      const currentIndex = setupSteps.findIndex(s => s.id === 'gift');
                                      if (currentIndex < setupSteps.length - 1) {
                                        setTimeout(() => {
                                          setOpenStep(setupSteps[currentIndex + 1].id);
                                        }, 500);
                                      } else {
                                        setOpenStep(null);
                                      }
                                    } catch (error) {
                                      console.error('Error submitting gift (manual entry):', error);
                                      alert('Failed to submit gift: ' + error.message);
                                    } finally {
                                      setScraping(false);
                }
              }}
                                  disabled={scraping || !giftUrl.trim() || !manualTitle.trim()}
                                  className="px-6"
                                >
                                  {scraping ? 'Submitting...' : 'Submit Gift'}
                                </Button>
                                <Button
                                  variant="secondary"
                                  onClick={() => {
                                    setShowManualEntry(false);
                                    setManualTitle('');
                                    setManualImageUrl('');
                                    setManualPrice('');
                                  }}
                                >
                                  Cancel
            </Button>
          </div>
                            </div>
                          )}
                        </div>
                      ) : (
                        <div className="space-y-4">
                          <div className="flex items-center gap-2 mb-4">
                            <span className="text-green-400 font-semibold">✓ Gift Submitted</span>
                          </div>
                          <div className="max-w-md">
                            <GiftCard
                              gift={userGift}
                              isWrapped={false}
                              ownerId={user.uid}
                              ownerName="You"
                              darkMode={true}
                            />
                          </div>
                          <Button
                            variant="danger"
                            onClick={async () => {
                              if (confirm('Are you sure you want to delete your gift? You can submit a new one.')) {
                                try {
                                  const participantRef = doc(db, 'parties', partyId, 'participants', user.uid);
                                  const batch = writeBatch(db);
                                  batch.delete(doc(db, 'gifts', userGift.id));
                                  batch.update(participantRef, {
                                    status: 'PENDING',
                                    ...seatGiftUnlink(),
                                    updatedAt: new Date(),
                                  });
                                  await batch.commit();
                                  setOpenStep(step.id);
                                } catch (error) {
                                  console.error('Error deleting gift:', error);
                                  alert('Failed to delete gift: ' + error.message);
                                }
                              }
                            }}
                            className="w-full sm:w-auto"
                          >
                            Change Gift
                          </Button>
                        </div>
                      )}
                    </div>
                  );
                case 'ready':
                  if (isAdmin) {
                    const nonAdminParticipants = committedLobbyGuests(participants, party?.adminId);
                    const allReady = nonAdminParticipants.length > 0 && nonAdminParticipants.every((p) => p.ready === true);
                    const readyCount = nonAdminParticipants.filter((p) => p.ready === true).length;
                    const totalCount = nonAdminParticipants.length;
                    
                    return (
                      <div className="p-6">
                        {allReady ? (
                          <div className="bg-green-500/10 border-2 border-green-500/30 rounded-lg p-4">
                            <div className="flex items-center gap-2 mb-2">
                              <span className="text-green-400 font-semibold">✓ All Participants Ready</span>
          </div>
                            <p className="text-sm text-slate-300">
                              All {totalCount} participant{totalCount !== 1 ? 's are' : ' is'} ready. You can start the game!
                            </p>
        </div>
                        ) : totalCount === 0 ? (
                          <div className="space-y-3">
                            <p className="text-slate-300">
                              Waiting for participants to join and mark themselves as ready.
                            </p>
                            <Button
                              onClick={() => setShowShareModal(true)}
                              className="w-full sm:w-auto"
                            >
                              📤 Share Party Link
                            </Button>
                          </div>
                        ) : (
                          <div className="space-y-3">
                            <p className="text-slate-300">
                              {readyCount} of {totalCount} participant{totalCount !== 1 ? 's are' : ' is'} ready.
                            </p>
                            <div className="space-y-2">
                              {participants
                                .filter((p) => p.status === 'GOING' && p.id !== party?.adminId)
                                .map((participant) => {
                                  const isBot = userIsBot[participant.id] || participant.id.startsWith('bot_');
                                  const pending = isPendingLobbySeat(participant, party?.adminId);
                                  const nameState = rosterNameStates[participant.id];

                                  return (
                                    <div
                                      key={participant.id}
                                      className={`flex items-center justify-between gap-2 min-w-0 p-3 rounded-lg ${
                                        isBot ? 'bg-purple-900/30 border border-purple-500/30' : 'bg-slate-800/50'
                                      }`}
                                    >
                                      <PlayerName
                                        nameState={nameState}
                                        id={participant.id}
                                        className="flex-1 text-white font-medium"
                                      />
                                      {isBot && (
                                        <span className="shrink-0 text-xs bg-purple-500/20 text-purple-300 px-2 py-0.5 rounded border border-purple-500/30">
                                          🤖 Bot
                                        </span>
                                      )}
                                      <span className={`shrink-0 px-3 py-1 rounded-full text-xs font-medium ${
                                        participant.ready === true
                                          ? 'bg-green-500/20 text-green-400 border border-green-500/30'
                                          : 'bg-amber-500/20 text-amber-400 border border-amber-500/30'
                                      }`}>
                                        {participant.ready === true
                                          ? '✓ Ready'
                                          : pending
                                            ? 'Still joining…'
                                            : 'Waiting...'}
                                      </span>
                                    </div>
                                  );
                                })}
                            </div>
                            <Button
                              onClick={() => setShowShareModal(true)}
                              variant="secondary"
                              className="w-full sm:w-auto"
                            >
                              📤 Share Party Link
                            </Button>
                  </div>
                  )}
                </div>
                    );
                  }
                  return null;
                default:
                  return null;
              }
            })();
            
            if (!stepContent && step.id === 'rules' && !isAdmin) return null;
            
            return (
              <div key={step.id} className="transition-all duration-300">
                <button
                  type="button"
                  onClick={() => {
                    if (isOpen) {
                      setOpenStep(null);
                    } else {
                      setOpenStep(step.id);
                      if (step.id === 'rules' && !editingRules) {
                        setEditingRules(false);
                      }
                    }
                  }}
                  className="w-full flex items-center gap-3 p-4 hover:bg-slate-800/50 transition-colors"
                >
                  <div className={`flex-shrink-0 w-10 h-10 rounded-full flex items-center justify-center font-bold text-lg transition-colors ${
                    step.completed 
                      ? 'bg-green-500 text-white' 
                      : isOpen
                        ? 'bg-green-500 text-white'
                        : 'bg-slate-800 text-slate-400'
                  }`}>
                    {step.completed ? '✓' : index + 1}
                  </div>
                  <span className={`flex-1 text-left font-medium ${
                    step.completed ? 'text-slate-300' : 'text-white'
                  }`}>
                    {step.label}
                </span>
                  <svg
                    className={`w-5 h-5 text-slate-400 transition-transform duration-300 ${isOpen ? 'rotate-180' : ''}`}
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                  </svg>
                </button>
                <div
                  className={`overflow-hidden transition-all duration-300 ease-in-out ${
                    isOpen ? 'max-h-[2000px] opacity-100' : 'max-h-0 opacity-0'
                  }`}
                >
                  {stepContent}
                </div>
              </div>
            );
          })}
        </div>
      </div>
      )}

      {/* Host start — mirrors GuestJoinCard: one card, step pills, one primary CTA, one helper line */}
      {party.status === 'LOBBY' && isAdmin && (() => {
        const nonAdminParticipants = committedLobbyGuests(participants, party?.adminId);
        const allReady = nonAdminParticipants.length > 0 && nonAdminParticipants.every((p) => p.ready === true);
        const readyCount = nonAdminParticipants.filter((p) => p.ready === true).length;
        const totalCount = nonAdminParticipants.length;
        const displayedInvites = filterVisiblePendingInvites(pendingInvites, participants);
        const hostPresent = participants.some((p) => p.id === party?.adminId && p.status === 'GOING');
        const totalParticipants = (hostPresent ? 1 : 0) + totalCount + displayedInvites.length;
        const hasGift = !!userGift;
        const enoughPeople = totalParticipants >= 2;
        const canStart = allReady && enoughPeople && hasGift;
        const startSteps = [
          { id: 'gift', label: 'Your gift', done: hasGift },
          { id: 'people', label: 'Your guests', done: enoughPeople },
          { id: 'ready', label: 'All ready', done: allReady && totalCount > 0 },
        ];
        const remaining = startSteps.filter((s) => !s.done).length;
        const startCtaClass =
          'inline-flex items-center justify-center gap-2 w-full min-h-12 px-4 py-3 rounded-md text-lg font-semibold text-white bg-gradient-to-r from-indigo-600 to-purple-600 disabled:opacity-50 disabled:cursor-not-allowed focus:outline-none focus-visible:ring-2 focus-visible:ring-purple-500 focus-visible:ring-offset-2 focus-visible:ring-offset-slate-950';

        return (
          <section
            key="action-section"
            data-testid="host-start-card"
            aria-labelledby="host-start-heading"
            className="w-full max-w-md mx-auto mb-28 bg-slate-900/80 backdrop-blur-xl border border-white/10 shadow-2xl rounded-2xl p-4 sm:p-6 space-y-5"
          >
            <div className="space-y-1">
              <h2 id="host-start-heading" className="text-xl sm:text-2xl font-bold text-white">
                Ready to start?
              </h2>
              <p className="text-sm text-slate-300">
                {canStart
                  ? 'Everyone is in. Start when you are.'
                  : remaining === 1
                    ? '1 step left, then you can start.'
                    : `${remaining} steps left before you can start.`}
              </p>
            </div>

            <div>
              <ol className="grid grid-cols-3 gap-2" aria-label="Start requirements">
                {startSteps.map((step) => (
                  <li
                    key={step.id}
                    data-done={step.done ? 'true' : 'false'}
                    className={`flex items-center gap-1.5 min-h-11 px-2 rounded-lg border text-xs sm:text-sm leading-tight ${
                      step.done
                        ? 'border-green-500/40 bg-green-500/10 text-green-200'
                        : 'border-white/10 bg-slate-950/40 text-slate-300'
                    }`}
                  >
                    {step.done ? (
                      <CheckCircleIcon className="w-5 h-5 shrink-0 text-green-400" aria-hidden="true" />
                    ) : (
                      <span className="w-5 h-5 shrink-0 rounded-full border-2 border-slate-500" aria-hidden="true" />
                    )}
                    <span>{step.label}</span>
                  </li>
                ))}
              </ol>
              {!allReady && enoughPeople && totalCount > 0 && (
                <p className="mt-2 text-sm text-slate-400" role="status">
                  {readyCount} of {totalCount} guest{totalCount === 1 ? '' : 's'} ready
                </p>
              )}
            </div>

            {canStart && (
              <p className="flex items-start gap-2 text-base text-green-300" role="status" aria-live="polite">
                <CheckCircleIcon className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
                <span>You&apos;re clear to start the game.</span>
              </p>
            )}

            <div className="space-y-2">
              {/* Mobile sticky CTA — helper lives once below, not again here */}
              <div className="md:hidden fixed bottom-6 left-4 right-4 z-50">
                <button
                  type="button"
                  onClick={handleStartGame}
                  disabled={!canStart}
                  className={`${startCtaClass} shadow-2xl border border-white/10`}
                >
                  {canStart ? 'Start game' : 'Waiting…'}
                </button>
              </div>
              <div className="hidden md:block">
                <button
                  type="button"
                  onClick={handleStartGame}
                  disabled={!canStart}
                  className={startCtaClass}
                >
                  {canStart ? 'Start game' : 'Waiting…'}
                </button>
              </div>
              {canStart && (
                <p className="text-sm text-slate-400">
                  Once you start, everyone can begin picking gifts.
                </p>
              )}
              {/* Spacer so sticky CTA does not cover the helper on small screens */}
              <div className="md:hidden h-16" aria-hidden="true" />
            </div>
          </section>
        );
      })()}

      <PartyShareModal
        isOpen={showShareModal}
        onClose={() => setShowShareModal(false)}
        partyId={partyId}
        isGoogleHost={isGoogleHost}
        share={shareInvite}
      />

      <Modal
        isOpen={Boolean(removeTarget)}
        onClose={() => {
          if (!removingPerson) setRemoveTarget(null);
        }}
        title={removeTarget?.title}
        titleId="lobby-remove-person-title"
      >
        <p className="text-sm text-slate-300 mb-6">{removeTarget?.body}</p>
        <div className="flex gap-3 justify-end">
          <Button
            type="button"
            autoFocus
            disabled={removingPerson}
            onClick={() => setRemoveTarget(null)}
            className="text-slate-400 hover:text-white bg-transparent border border-slate-700 hover:border-slate-600"
          >
            Cancel
          </Button>
          <Button
            type="button"
            variant="danger"
            disabled={removingPerson}
            onClick={confirmRemovePerson}
          >
            Remove
          </Button>
        </div>
      </Modal>

      {/* Email Invite Modal */}
      <Modal
        isOpen={showInviteModal}
        onClose={() => setShowInviteModal(false)}
        title="Send Invite"
      >
        <Input
          type="email"
          label="Email Address"
          placeholder="friend@example.com"
          value={inviteEmail}
          onChange={(e) => setInviteEmail(e.target.value)}
          required
        />
        <div className="flex gap-3 justify-end mt-4">
          <Button variant="secondary" onClick={() => setShowInviteModal(false)}>
            Cancel
          </Button>
          <Button onClick={handleSendInvite}>Send Invite</Button>
        </div>
      </Modal>

      {/* Developer Simulation Controls - Only visible when ?sim=true */}
      <SimulationControls socket={socket} partyId={partyId} />
    </div>
  );
}

