/**
 * Home Page
 */
import { useState, useEffect, useRef } from 'react';
import { useAuth } from '../hooks/useAuth.js';
import {
  OPEN_CREATE_PARTY_AFTER_AUTH_KEY,
  PENDING_HOST_CTA_KEY,
  clearOpenCreatePartyAfterAuthUnlessGoogleSignInSucceeded,
  focusHostHeroCta,
  useHostFreeGame,
} from '../hooks/useHostFreeGame.js';

export {
  OPEN_CREATE_PARTY_AFTER_AUTH_KEY,
  clearOpenCreatePartyAfterAuthUnlessGoogleSignInSucceeded,
} from '../hooks/useHostFreeGame.js';
import { Button } from '../components/ui/Button.jsx';
import { Modal } from '../components/ui/Modal.jsx';
import { Menu } from '@headlessui/react';
import { GiftIcon, EllipsisVerticalIcon } from '@heroicons/react/24/outline';
import { useNavigate, Link, useLocation } from 'react-router-dom';
import { collection, doc, query, where, onSnapshot, deleteDoc, getDoc } from 'firebase/firestore';
import { db } from '../utils/firebase.js';
import {
  hostDisplayNameForPartyDoc,
  isValidPublicHostDisplayName,
} from '../../../server/lib/display-names.js';
import {
  trackCreateParty,
  trackButtonClick,
  trackGameAbandoned,
  trackError,
  setOrganizerUserProperty,
} from '../utils/analytics.js';
import { createPartyWithInviteToken } from '../utils/partyInvite.js';
import { seatNameFields } from '../utils/seatDisplayName.js';
import { usePartyModal } from '../contexts/PartyModalContext.jsx';
import { JoinPartyBox } from '../components/JoinPartyBox.jsx';
import { userSignedInWithGoogle } from '../utils/partyInviteCopy.js';
import { Footer } from '../components/Footer.jsx';
import { SEO } from '../components/SEO.jsx';
import { Snowflakes } from '../components/Snowflakes.jsx';
import {
  FEATURE_CARDS,
  HOME_SEO_TITLE,
  LANDING_COPY,
  HOME_BODY_LINKS,
  SEO_DEFAULT_DESCRIPTION,
  SIGNED_IN_COPY,
} from '../utils/landingMarketingCopy.js';
import { organizationJsonLd, webSiteJsonLd } from '../seo/jsonLd.js';
import {
  formatJoinedCount,
  formatPartyListDate,
  formatPartyStatus,
  hostCanDeletePartyFromHome,
  homeDeletePartyTitle,
  HOME_DELETE_PARTY_COPY,
  HOME_PARTY_CANCELED_NOTICE,
  HOME_PARTY_NOTICE_CANCELED,
  partyEntryButtonLabel,
  partyHomeNextStep,
  partyHomeRuleFacts,
  PARTIES_LOAD_ERROR,
} from '../utils/partyUiCopy.js';
import { REQUEST_TIMEOUT_MS, withTimeout } from '../utils/withTimeout.js';

function HomeNotice({ notice, onDismiss }) {
  const isError = notice.tone === 'error';
  const [paused, setPaused] = useState(false);
  const onDismissRef = useRef(onDismiss);
  onDismissRef.current = onDismiss;

  useEffect(() => {
    if (paused) return undefined;
    const timer = setTimeout(() => onDismissRef.current(), isError ? 8000 : 6000);
    return () => clearTimeout(timer);
  }, [paused, isError, notice.message]);

  return (
    <div
      className="fixed top-20 left-4 right-4 sm:left-auto sm:right-4 sm:w-96 z-50"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
    >
      <div
        role={isError ? 'alert' : 'status'}
        data-testid="home-delete-party-status"
        className={`flex items-center gap-2 rounded-lg border border-white/10 border-l-4 bg-slate-900/95 pl-4 pr-1 py-1 text-sm text-slate-100 shadow-lg ${
          isError ? 'border-l-red-500' : 'border-l-emerald-400'
        }`}
      >
        <span className="flex-1 py-2">{notice.message}</span>
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss"
          className="inline-flex items-center justify-center min-h-11 min-w-11 px-2 text-slate-300 hover:text-white rounded focus:outline-none focus-visible:ring-2 focus-visible:ring-purple-500"
        >
          Dismiss
        </button>
      </div>
    </div>
  );
}

function sortPartiesByCreatedAt(parties) {
  return [...parties].sort((a, b) => {
    try {
      const aTime = a.createdAt?.toDate?.() || (a.createdAt ? new Date(a.createdAt) : new Date(0));
      const bTime = b.createdAt?.toDate?.() || (b.createdAt ? new Date(b.createdAt) : new Date(0));
      const aTimestamp = aTime instanceof Date ? aTime.getTime() : 0;
      const bTimestamp = bTime instanceof Date ? bTime.getTime() : 0;
      return bTimestamp - aTimestamp;
    } catch (e) {
      return 0;
    }
  });
}

function HomePartyCard({ party, participantCount, featured, onOpenDelete }) {
  const canDelete = hostCanDeletePartyFromHome(party);
  const title = party.title || 'Untitled Party';
  const dateLabel = formatPartyListDate(party.date, { withTime: featured });
  const joinedLabel = featured
    ? formatJoinedCount(participantCount)
    : (typeof participantCount === 'number' ? `${participantCount} Joined` : 'Joined');
  const nextStep = featured ? partyHomeNextStep(party.status) : null;
  const ruleFacts = featured ? partyHomeRuleFacts(party.config) : [];
  const featuredFacts = featured
    ? [
        { label: 'When', value: dateLabel },
        ...(joinedLabel ? [{ label: 'Joined', value: joinedLabel }] : []),
        ...ruleFacts,
      ]
    : [];

  return (
    <div className="group bg-white/5 border border-white/10 backdrop-blur-md rounded-xl shadow-lg hover:shadow-xl transition-all duration-300 overflow-hidden relative">
      <div className={featured ? 'p-6 md:p-8' : 'p-6'}>
        <div className="flex items-start justify-between mb-4">
          <div className="flex-1">
            <h3 className={`font-bold text-white mb-2 ${featured ? 'text-2xl md:text-3xl' : 'text-xl'}`}>
              {title}
            </h3>
            {!featured && (
              <>
                <div className="flex items-center gap-2 text-sm text-indigo-200 mb-2">
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
                  </svg>
                  <span>{dateLabel}</span>
                </div>
                <div className="flex items-center gap-2 text-sm text-indigo-200">
                  <span className="text-base" aria-hidden="true">👥</span>
                  <span>{joinedLabel}</span>
                </div>
              </>
            )}
          </div>
          <div className="flex items-start gap-2 flex-shrink-0">
            <span
              className={`px-2 py-1 text-xs uppercase tracking-wide rounded-full ${
                party.status === 'LOBBY'
                  ? 'bg-amber-500/10 text-amber-300 border border-amber-500/20'
                  : party.status === 'ACTIVE'
                  ? 'bg-green-500/10 text-green-400 border border-green-500/20'
                  : 'bg-slate-700/40 text-slate-400 border border-slate-600/50'
              }`}
            >
              {formatPartyStatus(party.status)}
            </span>
            {canDelete && (
              <Menu as="div" className="relative">
                <Menu.Button
                  onClick={(e) => e.stopPropagation()}
                  className="p-1.5 text-slate-600 hover:text-white rounded-lg transition-all"
                  title="Party options"
                >
                  <EllipsisVerticalIcon className="w-5 h-5" />
                </Menu.Button>
                <Menu.Items className="absolute right-0 mt-2 w-48 bg-slate-900/95 backdrop-blur-md border border-white/20 rounded-lg shadow-lg z-50">
                  <div className="py-1">
                    <Menu.Item>
                      {({ active }) => (
                        <button
                          type="button"
                          onClick={(e) => onOpenDelete(party, e)}
                          className={`${
                            active ? 'bg-red-500/20' : ''
                          } block w-full text-left px-4 py-2 text-sm text-red-400 hover:bg-red-500/20 transition-colors`}
                        >
                          Delete Party
                        </button>
                      )}
                    </Menu.Item>
                  </div>
                </Menu.Items>
              </Menu>
            )}
          </div>
        </div>

        {nextStep && (
          <p className="text-slate-300 max-w-2xl">{nextStep}</p>
        )}

        {featuredFacts.length > 0 && (
          <dl className="mt-6 grid grid-cols-2 sm:grid-cols-4 gap-4">
            {featuredFacts.map((fact) => (
              <div key={fact.label}>
                <dt className="text-xs uppercase tracking-wide text-slate-500">{fact.label}</dt>
                <dd className="mt-1 text-sm text-white">{fact.value}</dd>
              </div>
            ))}
          </dl>
        )}

        <div className={`pt-4 border-t border-white/10 ${featured ? 'mt-6' : ''}`}>
          <Link
            to={`/party/${party.id}`}
            className={`block font-medium bg-transparent border border-white/20 text-white hover:bg-purple-500/20 hover:border-purple-400/50 rounded-lg transition-all duration-200 text-center ${
              featured
                ? 'w-full md:w-auto md:min-w-48 px-6 py-3 text-base'
                : 'w-full px-4 py-2 text-sm'
            }`}
          >
            {partyEntryButtonLabel(party.status)}
          </Link>
        </div>
      </div>
    </div>
  );
}

export function Home() {
  const { user } = useAuth();
  const {
    authLoading,
    dismissHostSignInNotice,
    handleHostFreeGame,
    hostSignInNotice,
  } = useHostFreeGame();
  const hostHeroButtonRef = useRef(null);
  const hostParamHandledRef = useRef(false);
  const pendingHostCtaHandledRef = useRef(false);
  const [partyDate, setPartyDate] = useState('');
  const [partyTitle, setPartyTitle] = useState('');
  const [myParties, setMyParties] = useState([]);
  const [loadingParties, setLoadingParties] = useState(false);
  const [partiesError, setPartiesError] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deletePending, setDeletePending] = useState(false);
  const [notice, setNotice] = useState(null);
  const partyMapRef = useRef(new Map());
  const pendingDeleteIdsRef = useRef(new Set());
  const { showModal: showCreatePartyModal, setShowModal: setShowCreatePartyModal } = usePartyModal();
  const [participantCounts, setParticipantCounts] = useState({});
  const [isMobile, setIsMobile] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    if (location.state?.homePartyNotice !== HOME_PARTY_NOTICE_CANCELED) return;
    setNotice({ tone: 'success', message: HOME_PARTY_CANCELED_NOTICE });
    navigate(`${location.pathname}${location.search}`, { replace: true, state: null });
  }, [location.state, location.pathname, location.search, navigate]);

  // Track mobile breakpoint for 3D transform
  useEffect(() => {
    const checkMobile = () => {
      setIsMobile(window.innerWidth < 768);
    };
    checkMobile();
    window.addEventListener('resize', checkMobile);
    return () => window.removeEventListener('resize', checkMobile);
  }, []);

  // Check for redirect after authentication
  useEffect(() => {
    if (user) {
      const redirectPath = window.sessionStorage.getItem('redirectAfterAuth');
      if (redirectPath) {
        window.sessionStorage.removeItem('redirectAfterAuth');
        navigate(redirectPath);
        return;
      }
      if (window.sessionStorage.getItem(OPEN_CREATE_PARTY_AFTER_AUTH_KEY)) {
        window.sessionStorage.removeItem(OPEN_CREATE_PARTY_AFTER_AUTH_KEY);
        setShowCreatePartyModal(true);
      }
    }
  }, [user, navigate, setShowCreatePartyModal]);

  useEffect(() => {
    const pending = window.sessionStorage.getItem(PENDING_HOST_CTA_KEY);
    if (!pending) {
      pendingHostCtaHandledRef.current = false;
      return;
    }
    if (authLoading) {
      return;
    }
    if (pendingHostCtaHandledRef.current) {
      return;
    }
    pendingHostCtaHandledRef.current = true;
    window.sessionStorage.removeItem(PENDING_HOST_CTA_KEY);
    focusHostHeroCta(hostHeroButtonRef.current);
    void handleHostFreeGame(pending);
  }, [authLoading, handleHostFreeGame]);

  useEffect(() => {
    const params = new URLSearchParams(location.search);
    if (params.get('host') !== '1') {
      hostParamHandledRef.current = false;
      return;
    }
    if (authLoading) {
      return;
    }
    if (hostParamHandledRef.current) {
      return;
    }
    hostParamHandledRef.current = true;

    navigate('/', { replace: true });
    window.scrollTo(0, 0);

    if (user) {
      setShowCreatePartyModal(true);
      return;
    }

    focusHostHeroCta(hostHeroButtonRef.current);
  }, [location.search, user, authLoading, navigate, setShowCreatePartyModal]);

  // Subscribe to parties where user is admin OR participant
  useEffect(() => {
    if (!user) {
      partyMapRef.current.clear();
      pendingDeleteIdsRef.current.clear();
      setMyParties([]);
      setLoadingParties(false);
      setDeleteTarget(null);
      setDeletePending(false);
      setNotice(null);
      return;
    }

    setLoadingParties(true);
    setPartiesError(null);

    const partyMap = partyMapRef.current;
    partyMap.clear();
    const partyUnsubscribes = new Map(); // Track individual party listeners

    const updateParties = () => {
      const allParties = sortPartiesByCreatedAt(
        Array.from(partyMap.values()).filter((party) => !pendingDeleteIdsRef.current.has(party.id)),
      );
      setMyParties(allParties);
      setLoadingParties(false);
      setPartiesError(null);
    };

    // Subscribe to parties where user is admin
    const adminQuery = query(
      collection(db, 'parties'),
      where('adminId', '==', user.uid)
    );

    const unsubscribeAdmin = onSnapshot(
      adminQuery,
      (snapshot) => {
        const seen = new Set();
        snapshot.docs.forEach((docSnap) => {
          seen.add(docSnap.id);
          partyMap.set(docSnap.id, {
            id: docSnap.id,
            ...docSnap.data(),
            isAdmin: true,
          });
        });
        // Drop parties that left the query; previously the map only grew, so a
        // deleted card stayed on Home until a full reload.
        for (const id of [...partyMap.keys()]) {
          if (!seen.has(id)) {
            partyMap.delete(id);
          }
        }
        updateParties();
      },
      (error) => {
        console.error('Error fetching admin parties:', error);
        setPartiesError(error.message || 'Failed to load parties');
        setLoadingParties(false);
      }
    );

    // NOTE: CollectionGroup queries for participants are disabled due to Firestore security rule complexity
    // Users will see parties they're admin of. Participant parties will appear once they visit them.
    // This is a temporary solution - a better approach would be to store party IDs in user documents
    // or use a server-side Cloud Function to query participants.

    return () => {
      unsubscribeAdmin();
      // Clean up all party listeners
      partyUnsubscribes.forEach(unsubscribe => unsubscribe());
      partyUnsubscribes.clear();
    };
  }, [user]);

  // Subscribe to participant counts only for legacy parties that lack participantCount.
  useEffect(() => {
    if (!user) {
      return;
    }

    const unsubscribes = [];
    const legacyParties = myParties.filter(
      (party) => typeof party.participantCount !== 'number',
    );

    legacyParties.forEach((party) => {
      const participantsQuery = query(collection(db, 'parties', party.id, 'participants'));
      const unsubscribe = onSnapshot(participantsQuery, (snapshot) => {
        setParticipantCounts((prev) => ({
          ...prev,
          [party.id]: snapshot.size,
        }));
      }, (error) => {
        console.error(`Error fetching participants for party ${party.id}:`, error);
      });
      unsubscribes.push(unsubscribe);
    });

    return () => {
      unsubscribes.forEach((unsubscribe) => unsubscribe());
    };
  }, [user, myParties]);

  const closeDeleteConfirm = () => {
    if (deletePending) return;
    setDeleteTarget(null);
  };

  const openDeleteConfirm = (party, event) => {
    event.preventDefault();
    event.stopPropagation();
    if (deletePending) return;
    setNotice(null);
    setDeleteTarget(party);
  };

  const confirmDeleteParty = async () => {
    if (!deleteTarget || deletePending) return;
    const party = deleteTarget;
    const partyId = party.id;
    setDeletePending(true);
    pendingDeleteIdsRef.current.add(partyId);
    partyMapRef.current.delete(partyId);
    setDeleteTarget(null);
    setMyParties((prev) => prev.filter((item) => item.id !== partyId));

    try {
      await withTimeout((async () => {
        const partyDoc = await getDoc(doc(db, 'parties', partyId));
        await deleteDoc(doc(db, 'parties', partyId));
        const partyData = partyDoc.data();
        if (partyData?.status === 'ACTIVE' || partyData?.status === 'LOBBY') {
          const participantCount = partyData?.participantCount || 0;
          const phase = partyData?.status === 'ACTIVE' ? 'in_progress' : 'lobby';
          trackGameAbandoned(partyId, phase, participantCount);
        }
      })(), REQUEST_TIMEOUT_MS);
      setNotice({ tone: 'success', message: HOME_DELETE_PARTY_COPY.success });
    } catch (error) {
      pendingDeleteIdsRef.current.delete(partyId);
      partyMapRef.current.set(partyId, party);
      setMyParties((prev) => sortPartiesByCreatedAt([...prev.filter((item) => item.id !== partyId), party]));
      console.error('Error deleting party:', error);
      trackError('delete_party_failed', error.message, 'Home');
      setNotice({ tone: 'error', message: HOME_DELETE_PARTY_COPY.error });
    } finally {
      setDeletePending(false);
    }
  };

  const handleCreateParty = async () => {
    if (!user) {
      alert('Please sign in first');
      return;
    }

    const title = partyTitle.trim();
    if (!title) {
      alert('Please enter a game title');
      return;
    }

    try {
      const hostDisplayName = hostDisplayNameForPartyDoc(
        user.uid,
        user.displayName,
        user.email,
      );
      const partyPayload = {
        adminId: user.uid,
        title,
        status: 'LOBBY',
        config: {
          maxSteals: 3,
          returnToStart: false,
          priceLimit: null,
        },
        createdAt: new Date(),
        updatedAt: new Date(),
      };
      if (partyDate) {
        partyPayload.date = new Date(partyDate);
      }
      if (hostDisplayName != null && isValidPublicHostDisplayName(hostDisplayName)) {
        partyPayload.hostDisplayName = hostDisplayName;
      }
      // One batch: party (seat count 1), the host's participant seat, and the invite token
      const partyId = await createPartyWithInviteToken(db, user.uid, partyPayload, {
        status: 'PENDING',
        turnNumber: null,
        ready: false,
        joinedAt: new Date(),
        updatedAt: new Date(),
        ...seatNameFields(user.displayName, user.email),
      });

      // Track party creation
      trackCreateParty({
        party_id: partyId,
        title: partyTitle,
        date: partyDate,
      });
      setOrganizerUserProperty();

      // Reset form and close modal
      setPartyTitle('');
      setPartyDate('');
      setShowCreatePartyModal(false);

      navigate(`/party/${partyId}`);
    } catch (error) {
      console.error('Error creating party:', error);
      alert('Failed to create party: ' + error.message);
    }
  };

  // Live story state engine for hero section
  const [gameState, setGameState] = useState(0);
  const gameEvents = [
    {
      text: "Brian unwrapped the Vintage Vinyl! 🎸",
      action: "reveal"
    },
    {
      text: "Sarah snagged the Espresso Machine! ☕️",
      action: "steal"
    },
    {
      text: LANDING_COPY.demoToastFrozen,
      action: "lock"
    }
  ];

  useEffect(() => {
    if (!user) {
      const interval = setInterval(() => {
        setGameState((prev) => (prev + 1) % gameEvents.length);
      }, 3500);
      return () => clearInterval(interval);
    }
  }, [user]);

  const scrollToFeatures = () => {
    const featuresSection = document.getElementById('features-section');
    if (featuresSection) {
      featuresSection.scrollIntoView({ behavior: 'smooth' });
    }
  };

  if (!user) {
    return (
      <>
      <SEO
        title={HOME_SEO_TITLE}
        description={SEO_DEFAULT_DESCRIPTION}
        url="/"
        jsonLd={[organizationJsonLd(), webSiteJsonLd()]}
      />
      <Snowflakes variant="landing" />
      {/* Mobile: -mt-4 and pt-0 pull the hero up so the Join button fits the first 320x640 screen. */}
      <div className="-mt-4 sm:mt-0 min-h-screen bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-purple-900 via-slate-900 to-black relative overflow-hidden">
        {/* Hero Section */}
        <div className="relative overflow-hidden">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-0 sm:pt-8 md:pt-32 pb-16 relative z-10">
            <div className="text-center">
              <h1 className="text-2xl sm:text-4xl md:text-6xl font-bold text-white mb-3 sm:mb-6 tracking-tight">
                <span className="sm:hidden">{LANDING_COPY.heroHeadlineMobile}</span>
                <span className="hidden sm:inline">{LANDING_COPY.heroHeadline}</span>
              </h1>
              <p className="text-lg md:text-xl text-gray-100 mb-3 sm:mb-8 max-w-3xl mx-auto leading-relaxed">
                <span className="sm:hidden">{LANDING_COPY.heroSubheadMobile}</span>
                <span className="hidden sm:inline">{LANDING_COPY.heroSubhead}</span>
              </p>
              
              {/* CTAs */}
              {hostSignInNotice ? (
                <p
                  role="alert"
                  className="text-amber-200 bg-amber-500/10 border border-amber-400/30 rounded-lg px-4 py-3 mb-4 max-w-xl mx-auto text-sm"
                >
                  {hostSignInNotice}{' '}
                  <button
                    type="button"
                    className="underline text-amber-100"
                    onClick={dismissHostSignInNotice}
                  >
                    Dismiss
                  </button>
                </p>
              ) : null}
              <div className="flex flex-col sm:flex-row items-center justify-center gap-2 sm:gap-4 mb-3">
                <button
                  ref={hostHeroButtonRef}
                  id="host-free-game-cta"
                  type="button"
                  onClick={() => void handleHostFreeGame('hero')}
                  className="min-h-11 px-8 py-2 sm:py-4 text-lg font-semibold bg-gradient-to-r from-indigo-500 to-purple-600 text-white rounded-lg hover:from-indigo-600 hover:to-purple-700 transition-all shadow-lg"
                >
                  {LANDING_COPY.primaryCta}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    trackButtonClick(LANDING_COPY.secondaryCta, 'hero');
                    scrollToFeatures();
                  }}
                  className="min-h-11 px-8 py-2 sm:py-4 text-lg font-semibold bg-white/10 backdrop-blur-md text-gray-100 border border-white/25 rounded-lg hover:bg-white/10 transition-all"
                >
                  {LANDING_COPY.secondaryCta}
                </button>
              </div>
              <p className="text-sm text-gray-300 mb-3 sm:mb-6">{LANDING_COPY.microline}</p>
              <JoinPartyBox className="mb-6" />
              <nav aria-label="More about StealOrReveal" className="max-w-xl mx-auto mb-12 space-y-2 text-sm sm:text-base">
                {HOME_BODY_LINKS.map((item) => (
                  <div key={item.path}>
                    <Link to={item.path} className="text-purple-200 hover:text-white underline">
                      {item.text}
                    </Link>
                  </div>
                ))}
              </nav>

              {/* Tilted UI Mockup Placeholder */}
              <div className="max-w-4xl mx-auto mt-16 relative">
                <div 
                  className="bg-white/10 backdrop-blur-md border border-white/20 rounded-2xl p-4 md:p-8 shadow-[0_0_40px_-10px_rgba(168,85,247,0.4)]"
                  style={{
                    ...(!isMobile ? {
                      transform: 'perspective(1000px) rotateX(5deg) rotateY(-5deg)',
                      transformStyle: 'preserve-3d',
                    } : {}),
                    boxShadow: '0 0 40px -10px rgba(168,85,247,0.4), inset 0 0 20px rgba(168,85,247,0.1)'
                  }}
                >
                  <div className="bg-gradient-to-br from-purple-500/20 to-indigo-500/20 rounded-lg p-3 md:p-6 relative overflow-hidden">
                    {/* Fade effect at bottom - only visible on mobile */}
                    <div className="md:hidden absolute bottom-0 left-0 right-0 h-16 bg-gradient-to-t from-black via-slate-900/50 to-transparent pointer-events-none z-10"></div>
                    {/* Game Board Grid - 2 columns on mobile, 3 on desktop */}
                    <div className="grid grid-cols-2 md:grid-cols-3 gap-2 md:gap-4">
                      {/* Revealed Card #1 - Espresso Machine (Dynamic Owner) */}
                      <div className="bg-white/10 border border-white/10 backdrop-blur-sm rounded-lg p-2 md:p-4 flex flex-col justify-between aspect-square hover:bg-white/20 transition-all duration-500 relative">
                        <div className="flex flex-col items-center flex-1 justify-center">
                          <div className="text-3xl md:text-5xl mb-1 md:mb-3">☕</div>
                          <p className="text-xs md:text-base font-semibold text-white text-center truncate w-full px-1">Espresso Machine</p>
                        </div>
                        <div className="bg-black/20 w-full p-1 md:p-2 rounded-b-lg flex items-center gap-1 md:gap-2">
                          {gameState === 1 ? (
                            <>
                              <div className="w-4 h-4 md:w-6 md:h-6 rounded-full bg-indigo-500 flex items-center justify-center text-white text-[10px] md:text-xs font-bold">S</div>
                              <span className="text-indigo-300 text-[10px] md:text-xs font-semibold animate-pulse truncate">Held by: Sarah</span>
                            </>
                          ) : (
                            <>
                              <div className="w-4 h-4 md:w-6 md:h-6 rounded-full bg-blue-500 flex items-center justify-center text-white text-[10px] md:text-xs font-bold">T</div>
                              <span className="text-white/80 text-[10px] md:text-xs truncate">Held by: Tom</span>
                            </>
                          )}
                        </div>
                      </div>
                      
                      {/* Card #2 - Wrapped or Revealed (Vintage Vinyl) */}
                      {gameState === 0 ? (
                        <div className="bg-white/10 border border-white/10 backdrop-blur-sm rounded-lg p-2 md:p-4 flex flex-col justify-between aspect-square hover:bg-white/20 transition-all duration-500 relative">
                          <div className="flex flex-col items-center flex-1 justify-center">
                            <div className="text-3xl md:text-5xl mb-1 md:mb-3">🎸</div>
                            <p className="text-xs md:text-base font-semibold text-white text-center truncate w-full px-1">Vintage Vinyl</p>
                          </div>
                          <div className="bg-black/20 w-full p-1 md:p-2 rounded-b-lg flex items-center gap-1 md:gap-2">
                            <div className="w-4 h-4 md:w-6 md:h-6 rounded-full bg-purple-500 flex items-center justify-center text-white text-[10px] md:text-xs font-bold">B</div>
                            <span className="text-white/80 text-[10px] md:text-xs truncate">Held by: Brian</span>
                          </div>
                        </div>
                      ) : (
                        <div className="bg-indigo-900/40 border border-white/10 backdrop-blur-sm rounded-lg p-2 md:p-4 flex flex-col justify-between items-center aspect-square hover:bg-indigo-900/50 transition-all duration-500">
                          <div className="flex flex-col items-center flex-1 justify-center">
                            <div className="text-3xl md:text-5xl mb-1 md:mb-3">🎁</div>
                            <p className="text-sm md:text-lg font-bold text-white">Gift #2</p>
                          </div>
                          <span className="text-[10px] md:text-xs uppercase tracking-wide text-white/70">WRAPPED</span>
                        </div>
                      )}
                      
                      {/* Revealed Card #3 - Craft Beer Set */}
                      <div className="bg-white/10 border border-white/10 backdrop-blur-sm rounded-lg p-2 md:p-4 flex flex-col justify-between aspect-square hover:bg-white/20 transition-all duration-500 relative">
                        <div className="flex flex-col items-center flex-1 justify-center">
                          <div className="text-3xl md:text-5xl mb-1 md:mb-3">🍺</div>
                          <p className="text-xs md:text-base font-semibold text-white text-center truncate w-full px-1">Craft Beer Set</p>
                        </div>
                        <div className="bg-black/20 w-full p-1 md:p-2 rounded-b-lg flex items-center gap-1 md:gap-2">
                          <div className="w-4 h-4 md:w-6 md:h-6 rounded-full bg-purple-500 flex items-center justify-center text-white text-[10px] md:text-xs font-bold">B</div>
                          <span className="text-white/80 text-[10px] md:text-xs truncate">Held by: Brian</span>
                        </div>
                      </div>
                      
                      {/* Wrapped Gift #4 */}
                      <div className="bg-indigo-900/40 border border-white/10 backdrop-blur-sm rounded-lg p-2 md:p-4 flex flex-col justify-between items-center aspect-square hover:bg-indigo-900/50 transition-all duration-500">
                        <div className="flex flex-col items-center flex-1 justify-center">
                          <div className="text-3xl md:text-5xl mb-1 md:mb-3">🎁</div>
                          <p className="text-sm md:text-lg font-bold text-white">Gift #4</p>
                        </div>
                        <span className="text-[10px] md:text-xs uppercase tracking-wide text-white/70">WRAPPED</span>
                      </div>
                      
                      {/* Revealed Card #5 - Gaming Pass (Dynamic Lock State) */}
                      <div className={`bg-white/10 backdrop-blur-sm rounded-lg p-2 md:p-4 flex flex-col justify-between aspect-square hover:bg-white/20 transition-all duration-500 relative ${gameState === 2 ? 'border-cyan-400 border-2 shadow-[0_0_15px_rgba(34,211,238,0.4)]' : 'border border-white/10'}`}>
                        {gameState === 2 ? (
                          <div className="absolute top-1 right-1 md:top-2 md:right-2 bg-cyan-500 rounded-full px-1 py-0.5 md:px-2 md:py-1">
                            <span className="text-[10px] md:text-xs font-semibold text-black">LOCKED 🔒</span>
                          </div>
                        ) : (
                          <div className="absolute top-1 right-1 md:top-2 md:right-2 bg-red-500/80 rounded-full px-1 py-0.5 md:px-2 md:py-1">
                            <span className="text-[10px] md:text-xs font-semibold text-white">2 Steals</span>
                          </div>
                        )}
                        <div className="flex flex-col items-center flex-1 justify-center">
                          <div className="text-3xl md:text-5xl mb-1 md:mb-3">🎮</div>
                          <p className="text-xs md:text-base font-semibold text-white text-center truncate w-full px-1">Gaming Pass</p>
                        </div>
                        <div className="bg-black/20 w-full p-1 md:p-2 rounded-b-lg flex items-center gap-1 md:gap-2">
                          <div className="w-4 h-4 md:w-6 md:h-6 rounded-full bg-green-500 flex items-center justify-center text-white text-[10px] md:text-xs font-bold">A</div>
                          <span className="text-white/80 text-[10px] md:text-xs truncate">Held by: Alex</span>
                        </div>
                      </div>
                      
                      {/* Wrapped Gift #6 */}
                      <div className="bg-indigo-900/40 border border-white/10 backdrop-blur-sm rounded-lg p-2 md:p-4 flex flex-col justify-between items-center aspect-square hover:bg-indigo-900/50 transition-all duration-500">
                        <div className="flex flex-col items-center flex-1 justify-center">
                          <div className="text-3xl md:text-5xl mb-1 md:mb-3">🎁</div>
                          <p className="text-sm md:text-lg font-bold text-white">Gift #6</p>
                        </div>
                        <span className="text-[10px] md:text-xs uppercase tracking-wide text-white/70">WRAPPED</span>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Live Toast - Positioned relative to game board */}
                <div className="absolute -bottom-8 -right-8 z-50">
                  <div className="bg-slate-800/80 backdrop-blur-md border border-white/20 rounded-lg px-6 py-4 shadow-lg animate-pulse-border">
                    <p className="text-white font-medium">
                      {gameEvents[gameState].text.includes('🎁') ? (
                        <>
                          {gameEvents[gameState].text.split('🎁')[0]}
                          <span className="inline-block animate-pulse-glow">🎁</span>
                          {gameEvents[gameState].text.split('🎁')[1]}
                        </>
                      ) : (
                        gameEvents[gameState].text
                      )}
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Features Section */}
          <div id="features-section" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pb-16">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mt-16">
              {FEATURE_CARDS.map((card) => (
                <div
                  key={card.title}
                  className="text-center p-6 md:p-8 bg-white/5 backdrop-blur-sm rounded-2xl border border-white/10 shadow-lg hover:shadow-xl transition-all"
                >
                  <div className="text-4xl mb-4">{card.emoji}</div>
                  <h3 className="text-lg md:text-xl font-bold text-white mb-3 tracking-tight">{card.title}</h3>
                  <p className="text-sm text-gray-100">{card.body}</p>
                </div>
              ))}
            </div>
          </div>

          {/* Remote Team Focused Section */}
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pb-16">
            <div className="grid md:grid-cols-2 gap-12 items-center">
              <div>
                <h2 className="text-3xl md:text-4xl font-bold text-white mb-6 tracking-tight">
                  {LANDING_COPY.sectionHeading}
                </h2>
                <ul className="space-y-4">
                  <li className="flex items-start gap-3">
                    <span className="text-2xl">✅</span>
                    <p className="text-gray-100 text-lg">{LANDING_COPY.calloutZoom}</p>
                  </li>
                  <li className="flex items-start gap-3">
                    <span className="text-2xl">🌍</span>
                    <p className="text-gray-100 text-lg">{LANDING_COPY.calloutTimezone}</p>
                  </li>
                  <li className="flex items-start gap-3">
                    <span className="text-2xl">🛡️</span>
                    <p className="text-gray-100 text-lg">{LANDING_COPY.calloutHr}</p>
                  </li>
                </ul>
              </div>
              <div className="bg-white/10 backdrop-blur-md rounded-xl border border-white/20 p-12 shadow-xl relative overflow-hidden">
                {/* Zoom Grid - 2x2 */}
                <div className="grid grid-cols-2 gap-4 aspect-video relative z-10">
                  {/* Video Call Square 1 - Active Speaker */}
                  <div className="bg-slate-800 border-2 border-green-500 rounded-lg relative overflow-hidden flex items-center justify-center">
                    <div className="w-16 h-16 rounded-full bg-gradient-to-tr from-pink-500 to-orange-400 flex items-center justify-center text-white text-xl font-bold">
                      S
                    </div>
                  </div>
                  
                  {/* Video Call Square 2 */}
                  <div className="bg-slate-800 border border-slate-700 rounded-lg relative overflow-hidden flex items-center justify-center">
                    <div className="w-16 h-16 rounded-full bg-gradient-to-tr from-blue-500 to-cyan-400 flex items-center justify-center text-white text-xl font-bold">
                      M
                    </div>
                    <div className="absolute bottom-2 left-2 bg-black/60 backdrop-blur-sm rounded px-2 py-1 flex items-center gap-1">
                      <svg className="w-3 h-3 text-red-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 11a7 7 0 01-7 7m0 0a7 7 0 01-7-7m7 7v4m0 0H8m4 0h4m-4-8a3 3 0 01-3-3V5a3 3 0 116 0v6a3 3 0 01-3 3z" />
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6" />
                      </svg>
                    </div>
                  </div>
                  
                  {/* Video Call Square 3 */}
                  <div className="bg-slate-800 border border-slate-700 rounded-lg relative overflow-hidden flex items-center justify-center">
                    <div className="w-16 h-16 rounded-full bg-gradient-to-tr from-purple-500 to-pink-400 flex items-center justify-center text-white text-xl font-bold">
                      J
                    </div>
                    <div className="absolute bottom-2 left-2 bg-black/60 backdrop-blur-sm rounded px-2 py-1 flex items-center gap-1">
                      <svg className="w-3 h-3 text-red-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 11a7 7 0 01-7 7m0 0a7 7 0 01-7-7m7 7v4m0 0H8m4 0h4m-4-8a3 3 0 01-3-3V5a3 3 0 116 0v6a3 3 0 01-3 3z" />
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6" />
                      </svg>
                    </div>
                  </div>
                  
                  {/* Video Call Square 4 */}
                  <div className="bg-slate-800 border border-slate-700 rounded-lg relative overflow-hidden flex items-center justify-center">
                    <div className="w-16 h-16 rounded-full bg-gradient-to-tr from-yellow-500 to-orange-400 flex items-center justify-center text-white text-xl font-bold">
                      A
                    </div>
                    <div className="absolute bottom-2 left-2 bg-black/60 backdrop-blur-sm rounded px-2 py-1 flex items-center gap-1">
                      <svg className="w-3 h-3 text-red-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 11a7 7 0 01-7 7m0 0a7 7 0 01-7-7m7 7v4m0 0H8m4 0h4m-4-8a3 3 0 01-3-3V5a3 3 0 116 0v6a3 3 0 01-3 3z" />
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6" />
                      </svg>
                    </div>
                  </div>
                </div>
                
                {/* Floating Reactions */}
                <div className="absolute top-8 right-8 text-3xl animate-float-reaction-1 z-20">😂</div>
                <div className="absolute top-16 left-8 text-2xl animate-float-reaction-2 z-20">🔥</div>
                <div className="absolute bottom-12 right-12 text-2xl animate-float-reaction-3 z-20">🎁</div>
                <div className="absolute bottom-8 left-12 text-xl animate-float-reaction-4 z-20">🎉</div>
              </div>
            </div>
          </div>
        </div>
        
        {/* Marketing Footer */}
        <Footer />
      </div>
      </>
    );
  }

  return (
    <>
    <SEO
      title={HOME_SEO_TITLE}
      description={SEO_DEFAULT_DESCRIPTION}
      url="/"
      jsonLd={[organizationJsonLd(), webSiteJsonLd()]}
    />
    <Snowflakes variant="signedIn" />
    {notice && <HomeNotice notice={notice} onDismiss={() => setNotice(null)} />}
    <div className="min-h-screen bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-purple-900 via-slate-900 to-black relative flex flex-col">
      {/* My Parties Section */}
      <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 z-10 pt-4">
        <JoinPartyBox className="mb-6 md:mx-0" />
        <div className={myParties.length === 0 ? 'mb-4 max-w-md' : 'mb-8'}>
          <h2 className="text-2xl md:text-3xl font-bold text-white mb-2">{SIGNED_IN_COPY.heading}</h2>
          <p className="text-slate-400">{SIGNED_IN_COPY.subheading}</p>
        </div>

        {loadingParties && (
          <div className="text-center py-12">
            <div className="inline-block animate-spin rounded-full h-12 w-12 border-b-2 border-purple-500"></div>
            <p className="mt-4 text-slate-400">Loading your parties...</p>
          </div>
        )}

        {partiesError && (
          <div className="bg-yellow-500/10 border-l-4 border-yellow-500/50 rounded-lg p-4 mb-6">
            <p className="text-sm text-yellow-300">{PARTIES_LOAD_ERROR}</p>
          </div>
        )}

        {myParties.length === 0 && !loadingParties && !partiesError && userSignedInWithGoogle(user) && (
          <div 
            onClick={() => setShowCreatePartyModal(true)}
            className="text-center px-6 py-8 bg-white/5 backdrop-blur-sm rounded-xl border-2 border-dashed border-white/10 hover:border-white/20 cursor-pointer transition-all w-full max-w-md mx-auto md:mx-0"
          >
            <GiftIcon className="w-12 h-12 text-white/20 mb-4 mx-auto" />
            <h3 className="text-white font-medium mb-2">{SIGNED_IN_COPY.emptyTitle}</h3>
            <p className="text-slate-400">{SIGNED_IN_COPY.emptyBody}</p>
          </div>
        )}

        {/* Phone-only create button: the header's create button is hidden below md. */}
        {myParties.length > 0 && !user.isAnonymous && userSignedInWithGoogle(user) && (
          <button
            type="button"
            onClick={() => setShowCreatePartyModal(true)}
            className="md:hidden w-full min-h-11 mb-6 px-4 py-3 text-lg font-semibold bg-gradient-to-r from-indigo-500 to-purple-600 text-white rounded-lg hover:from-indigo-600 hover:to-purple-700 transition-all shadow-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-purple-500 focus-visible:ring-offset-2 focus-visible:ring-offset-slate-950"
          >
            {LANDING_COPY.primaryCta}
          </button>
        )}

        {myParties.length > 0 && (
          <div
            data-testid="home-party-list"
            data-layout={myParties.length === 1 ? 'featured' : 'grid'}
            className={myParties.length === 1 ? '' : 'grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6'}
          >
            {myParties.map((party) => {
              const participantCount = typeof party.participantCount === 'number'
                ? party.participantCount
                : participantCounts[party.id];

              return (
                <HomePartyCard
                  key={party.id}
                  party={party}
                  participantCount={participantCount}
                  featured={myParties.length === 1}
                  onOpenDelete={openDeleteConfirm}
                />
              );
            })}
          </div>
        )}

        {/* Create Party Modal */}
      <Modal
        isOpen={Boolean(deleteTarget)}
        onClose={closeDeleteConfirm}
        title={deleteTarget ? homeDeletePartyTitle(deleteTarget.title) : HOME_DELETE_PARTY_COPY.untitledTitle}
        titleId="home-delete-party-title"
      >
        <p className="text-sm text-slate-300 mb-6">{HOME_DELETE_PARTY_COPY.body}</p>
        <div className="flex gap-3 justify-end">
          <Button
            type="button"
            autoFocus
            onClick={closeDeleteConfirm}
            className="text-slate-400 hover:text-white bg-transparent border border-slate-700 hover:border-slate-600"
          >
            {HOME_DELETE_PARTY_COPY.cancel}
          </Button>
          <Button
            type="button"
            variant="danger"
            disabled={deletePending}
            onClick={confirmDeleteParty}
          >
            {HOME_DELETE_PARTY_COPY.confirm}
          </Button>
        </div>
      </Modal>

        <Modal
          isOpen={showCreatePartyModal}
          onClose={() => {
            setShowCreatePartyModal(false);
            setPartyTitle('');
            setPartyDate('');
          }}
          title={SIGNED_IN_COPY.createModalTitle}
          className="max-w-lg"
        >
          <div className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-slate-300 mb-2" htmlFor="create-party-title">
                Party Title <span className="text-red-400">*</span>
              </label>
              <input
                id="create-party-title"
                type="text"
                required
                placeholder={SIGNED_IN_COPY.partyPlaceholder}
                value={partyTitle}
                onChange={(e) => setPartyTitle(e.target.value)}
                className="w-full px-4 py-3 bg-slate-900/50 border border-slate-700 text-white placeholder:text-slate-400 rounded-lg focus:outline-none focus:ring-2 focus:ring-purple-500 focus:border-purple-500"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-300 mb-2" htmlFor="create-party-date">
                Party Date <span className="text-slate-500 font-normal">(optional)</span>
              </label>
              <input
                id="create-party-date"
                type="datetime-local"
                value={partyDate}
                onChange={(e) => setPartyDate(e.target.value)}
                className="w-full px-4 py-3 bg-slate-900/50 border border-slate-700 text-white rounded-lg focus:outline-none focus:ring-2 focus:ring-purple-500 focus:border-purple-500"
              />
            </div>
            <div className="flex gap-3 justify-end pt-4">
              <button
                onClick={() => {
                  setShowCreatePartyModal(false);
                  setPartyTitle('');
                  setPartyDate('');
                }}
                className="px-4 py-2 text-sm font-medium text-slate-300 border border-slate-700 rounded-lg hover:bg-slate-800/50 transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={handleCreateParty}
                disabled={!partyTitle.trim()}
                className="px-4 py-2 text-sm font-semibold text-white bg-gradient-to-r from-indigo-500 to-purple-600 rounded-lg hover:from-indigo-600 hover:to-purple-700 transition-all disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {SIGNED_IN_COPY.createSubmit}
              </button>
            </div>
          </div>
        </Modal>
      </div>
      
      {/* Micro Footer */}
      <div className="text-slate-600 text-xs py-8 border-t border-white/5 mt-auto">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex justify-between">
          <span>© {new Date().getFullYear()} StealOrReveal</span>
          <span className="flex gap-3">
            <Link to="/privacy" className="hover:text-slate-400 transition-colors">
              Privacy
            </Link>
            <Link to="/contact" className="hover:text-slate-400 transition-colors">
              Support
            </Link>
          </span>
        </div>
      </div>
      </div>
    </>
  );
}

