# Closure — EPH-20261219-H7C2 (GameRoom host join code)

## Shipped
- `client/src/components/GameRoomHostJoinCode.jsx`: host ACTIVE pill reads `parties/{partyId}/private/invite`, keeps a valid 8-character `code`, shows `XXXX-XXXX`, and copies it. Missing or failed reads hide the pill. The invite token is never shown.
- `client/src/pages/GameRoom.jsx`: mounts the pill in the HUD status column only when `isAdmin && party?.status === 'ACTIVE'`.
- `client/src/test/unit/gameRoomHostJoinCode.test.jsx`: enabled host visibility, disabled hide, missing code, failed read, thrown read, copy confirmation, and the GameRoom ACTIVE+admin gate.

## Not in this diff
- No `firestore.rules` change.
- No game server change.
- No lobby share or home join-box change.
- No game-mechanic change.

## Deferred
- Production deploy. Waiting for your go-ahead.
- Broader manual browser QA (non-host, ended game, dropped-player rejoin). Local host lobby share and GameRoom HUD code were confirmed.
- Full client suite re-run on a quiet machine. This run's `npm test` in `client/` failed 75 tests under load average ~77, including files that still timed out with this story stashed.
- Root `npm test` / `genesis:run` aliases.

## Ship commands
This is a client Hosting change. After you commit and merge to the branch you deploy from:

```bash
cd client && npm run build
```

Then deploy Firebase Hosting the way you usually do. No Cloud Run deploy is required for this story.

## Smoke after deploy
1. Host, game ACTIVE: GameRoom shows the formatted join code and copy. Copied! appears after copy.
2. Seated non-host: no code pill.
3. ENDED game: no code pill.
4. Dropped seated player: paste the copied code into the home join box and land back in the room.
