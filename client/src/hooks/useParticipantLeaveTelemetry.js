/**
 * Fire-and-forget leave signal when a seated player hides or unloads the party/game tab.
 * Presence during play stays on Redis; this is the least-invasive client-side complement.
 */
import { useEffect } from 'react';
import { trackParticipantLeft } from '../utils/analytics.js';

/**
 * @param {string | undefined | null} partyId
 * @param {boolean} seated - visitor has a confirmed seat in this party
 */
export function useParticipantLeaveTelemetry(partyId, seated) {
  useEffect(() => {
    if (!partyId || !seated || typeof window === 'undefined') {
      return undefined;
    }

    const onPageHide = () => {
      trackParticipantLeft(partyId, 'page_hide');
    };

    window.addEventListener('pagehide', onPageHide);
    return () => window.removeEventListener('pagehide', onPageHide);
  }, [partyId, seated]);
}