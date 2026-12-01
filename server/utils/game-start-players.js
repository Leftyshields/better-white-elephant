/**
 * Players who actually enter the game: GOING seats that have a gift.
 * Invite-link seats are written GOING before name/gift/Ready; empty ones must
 * not block start or join the turn order.
 *
 * @param {Array<{ id: string, status?: string }>} goingParticipants
 * @param {Array<{ submitterId?: string | null }>} gifts
 * @returns {{ players: typeof goingParticipants, playerGifts: typeof gifts }}
 */
export function playersWithGiftsForStart(goingParticipants, gifts) {
  const giftSubmitterIds = new Set(
    (gifts || [])
      .map((g) => g?.submitterId)
      .filter((id) => typeof id === 'string' && id.length > 0),
  );
  const players = (goingParticipants || []).filter((p) => giftSubmitterIds.has(p.id));
  const playerIds = new Set(players.map((p) => p.id));
  const playerGifts = (gifts || []).filter((g) => playerIds.has(g?.submitterId));
  return { players, playerGifts };
}
