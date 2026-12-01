/**
 * User-facing party list and status labels.
 */

export function formatPartyStatus(status) {
  switch (status) {
    case 'LOBBY':
      return 'Lobby';
    case 'ACTIVE':
      return 'In progress';
    case 'ENDED':
      return 'Ended';
    case 'CANCELLED':
      return 'Canceled';
    default:
      return status;
  }
}

export function partyEntryButtonLabel(status) {
  if (status === 'LOBBY') {
    return 'Open lobby';
  }
  if (status === 'ACTIVE' || status === 'ENDED') {
    return 'Open game';
  }
  return 'Open lobby';
}

function partyDateObject(dateValue) {
  if (!dateValue) return null;
  const date = typeof dateValue.toDate === 'function' ? dateValue.toDate() : dateValue;
  if (!(date instanceof Date) || Number.isNaN(date.getTime())) return null;
  return date;
}

/** Compact list date, or a weekday-and-time line for the single featured card. */
export function formatPartyListDate(dateValue, { withTime = false } = {}) {
  const date = partyDateObject(dateValue);
  if (!date) return 'No date set';
  if (!withTime) {
    return date.toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
  }
  return date.toLocaleString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

/** Sentence count for the featured card. Null when the count is not known yet. */
export function formatJoinedCount(count) {
  if (typeof count !== 'number' || !Number.isFinite(count)) return null;
  if (count === 1) return '1 person joined';
  return `${count} people joined`;
}

/** What to do next, shown only when this party is the only card on Home. */
export function partyHomeNextStep(status) {
  switch (status) {
    case 'LOBBY':
      return 'Share the party code from the lobby, then start when everyone has a gift.';
    case 'ACTIVE':
      return 'This game is in progress. Open it to see whose turn it is.';
    case 'ENDED':
      return 'This game is over. Open it to see who kept each gift.';
    case 'CANCELLED':
      return 'This party was canceled.';
    default:
      return null;
  }
}

/** Rules already stored on the party. Omitted when the host has not set them. */
export function partyHomeRuleFacts(config) {
  if (!config || typeof config !== 'object') return [];
  const facts = [];
  const stealLimit = Number(config.maxSteals);
  if (Number.isInteger(stealLimit) && stealLimit >= 1) {
    facts.push({ label: 'Steal limit', value: String(stealLimit) });
  }
  if (typeof config.returnToStart === 'boolean') {
    facts.push({ label: 'Boomerang', value: config.returnToStart ? 'On' : 'Off' });
  }
  return facts;
}

export const PARTIES_LOAD_ERROR =
  "Your parties couldn't load. Refresh the page, or try again in a few minutes.";

/** Firestore allows party delete only when status is ENDED or CANCELLED (see firestore.rules). */
export function hostCanDeletePartyFromHome(party) {
  if (!party?.isAdmin) {
    return false;
  }
  return party.status === 'ENDED' || party.status === 'CANCELLED';
}

export function homeDeletePartyTitle(partyTitle) {
  const title = typeof partyTitle === 'string' ? partyTitle.trim() : '';
  return title ? `Delete ${title}?` : 'Delete this party?';
}

export const HOME_DELETE_PARTY_COPY = {
  untitledTitle: 'Delete this party?',
  body: "It's gone for your guests too. You can't undo this.",
  cancel: 'Cancel',
  confirm: 'Delete party',
  success: 'Party deleted.',
  error: "Couldn't delete the party. Try again.",
};

/** Location state value + copy for post-cancel feedback on Home (same status line as delete). */
export const HOME_PARTY_NOTICE_CANCELED = 'canceled';
export const HOME_PARTY_CANCELED_NOTICE = 'Party canceled.';
