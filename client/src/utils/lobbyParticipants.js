/**
 * Lobby seat helpers. Invite links write a GOING seat as soon as the link opens
 * (background join), before name/gift/Ready. Those empty seats must not block
 * "everyone ready" or inflate the player count.
 */

/** Non-host GOING seat that has started joining (name, gift, or Ready). */
export function isCommittedLobbyGuest(participant, adminId) {
  if (!participant || participant.status !== 'GOING') return false;
  if (adminId && participant.id === adminId) return false;
  if (participant.ready === true || participant.hasGift === true) return true;
  const name = typeof participant.displayName === 'string' ? participant.displayName.trim() : '';
  return name.length > 0;
}

/** Non-host GOING seat that only opened the link and never finished joining. */
export function isPendingLobbySeat(participant, adminId) {
  if (!participant || participant.status !== 'GOING') return false;
  if (adminId && participant.id === adminId) return false;
  return !isCommittedLobbyGuest(participant, adminId);
}

/** Guests the host must wait on before Start (excludes empty link-open seats). */
export function committedLobbyGuests(participants, adminId) {
  return (participants || []).filter((p) => isCommittedLobbyGuest(p, adminId));
}
