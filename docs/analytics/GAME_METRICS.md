# gameMetrics aggregate store (PR 1a)

Firestore collection `gameMetrics`, one document per party (`partyId` = document id). Written only by Cloud Functions (Admin SDK). Clients cannot read or write it.

## Purpose

Party documents are deleted 30 days after a game ends. These aggregate rows keep non-personal counts and timestamps for baseline reporting after deletion.

## Schema (schemaVersion 1)

| Field | Meaning |
|---|---|
| partyId | Document id (random party id, not personal) |
| schemaVersion | Always `1` |
| createdAt | From `party.createdAt` |
| partyDate | `party.date` or null |
| startedAt | First time status became ACTIVE (trigger time); backfill uses first history timestamp with `startedAtApprox: true` |
| startedAtApprox | True when `startedAt` came from backfill/sweep history, not the ACTIVE transition |
| endedAt | `party.endedAt` when ENDED |
| lastActivityAt | Last seen `party.updatedAt` |
| status | Last seen `LOBBY`, `ACTIVE`, `ENDED`, `CANCELLED`, or `DELETED` |
| outcome | See below |
| abandonedAt | When an abandonment rule fired (null unless outcome is `abandoned`) |
| abandonReason | `lobby_stale` or `active_stale` (null unless outcome is `abandoned`) |
| isTest | Sticky: true if any test rule ever matched |
| testReasons | `bot`, `fixture`, `title`, `internal_host`, or `override_production` |
| peakSeats | Running max of `participantCount` |
| peakEngagedSeats | Running max of seats that are the host, or have `hasGift` or `ready` |
| playersAtStart | `gameState.turnOrder.length` when the game started |
| playersAtEnd | `turnOrder.length` at end |
| actionCount | History length at end |
| stealCount | STEAL entries in history at end |
| boomerang | `config.returnToStart` |
| durationSeconds | `endedAt - startedAt` when both exist |
| source | `trigger`, `sweep`, `backfill`, or `retention_pre_delete` |
| completionRecorded | True after the first ENDED write (idempotent completion) |
| firstRecordedAt | First time this row was written |
| updatedAt | Last upsert time |

There is no `organizerKey`, host uid, title, email, or participant id on these documents. Organizer counts come from GA4.

## Outcomes

| outcome | When |
|---|---|
| `open` | Not completed, not abandoned, not cancelled |
| `completed` | Status `ENDED` |
| `cancelled` | Status `CANCELLED` (not abandoned; no `abandonedAt` / `abandonReason`) |
| `abandoned` | Stale LOBBY or stale ACTIVE per thresholds below |

Abandonment thresholds (change in `ABANDONMENT_THRESHOLDS` in `functions/gameMetricsLogic.js`):

- **LOBBY + party date:** more than 3 days after `partyDate` with no start → `lobby_stale`
- **LOBBY, no date:** no activity for 7 days (uses the later of `createdAt` and `lastActivityAt`) → `lobby_stale`
- **ACTIVE:** no update for 24 hours → `active_stale`

## Test vs production (`isTest`)

Computed in `classifyTest` (server side):

1. Any participant id starts with `bot_`
2. Host uid starts with `test-admin-`
3. Title matches `/\b(play)?test/i`
4. Host uid on `GAME_METRICS_INTERNAL_HOST_UIDS` (Cloud Functions list param, default empty)
5. Party id on `GAME_METRICS_PRODUCTION_OVERRIDE_PARTY_IDS` forces production when title heuristic is wrong

Once `isTest` is true it stays true.

## Writers

- `recordGameMetrics` — `onDocumentWritten('parties/{partyId}')`
- `gameMetricsSweep` — daily 01:00 UTC
- `dataRetentionCleanup` — snapshots each party immediately before its delete batch
- `scripts/backfill-game-metrics.mjs` — one-off; dry run by default, `--write` to persist

## Backfill

```bash
cd functions
node scripts/backfill-game-metrics.mjs          # dry run
node scripts/backfill-game-metrics.mjs --write   # writes gameMetrics only
```

Set optional params via env for local runs: `GAME_METRICS_INTERNAL_HOST_UIDS`, `GAME_METRICS_PRODUCTION_OVERRIDE_PARTY_IDS` (comma-separated; use fake ids in tests only).