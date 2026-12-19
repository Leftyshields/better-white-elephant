# Closure — EPH-20261217-8K4Q (active join code)

## Shipped (code, uncommitted until you commit)
- `server/lib/party-code.js`: a matching code resolves for LOBBY and ACTIVE. A new seat is written only in LOBBY. ACTIVE returns the party id and writes nothing.
- `server/routes/party-code.js`: comment only. `200 { partyId }` is still the only success body.
- `server/tests/party-code.test.mjs`: ACTIVE seated and unseated, ENDED and CANCELLED, and the route case.
- `tests/party-code.emulator.test.mjs`: same split. Not run here (needs the Firestore emulator).

## Not in this diff
- No client change. `JoinPartyBox` already opens `/party/:id`. `Party.jsx` already shows the room or the late card.
- No `firestore.rules` change.
- No mid-game seat, turn-order change, or gift change.
- Share-card branch and the stashed Vite proxy / sitemap edits were left alone.

## Deferred
- Production deploy. Waiting for your go-ahead.
- Emulator suite.
- Live smoke on stealorreveal.com.
- Root `npm test` / `genesis:run` aliases (already deferred from EPH-20261128-BFC7).

## Ship commands
Merge this branch to `main` first. The Cloud Run workflow checks `github.ref == refs/heads/main` and will not deploy a feature branch.

```bash
gh workflow run "Deploy game server to Cloud Run" --ref main
```

No Firebase Hosting deploy. The client bundle did not change.

## Smoke after deploy
1. Seated player, game already started: enter the code on the home join box. You should land in the room as that seat. The roster count should not change.
2. Someone with no seat: same code. You should see "This game has already started" and no new player.
3. Ended or cancelled code, and a nonsense code: the same generic error as before.
4. Lobby code: a new guest still gets a seat.
