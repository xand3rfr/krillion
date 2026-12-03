# Krillion

A daily naming game. Seven prompts a day, 25 seconds each, one answer per prompt.
Every valid answer sits in a rarity tier, and rarer answers sink you deeper:

| Tier | Points | Sink |
| --- | --- | --- |
| Plankton | 10 | 100 m |
| Too Clever | 15 | 150 m |
| Schooler | 30 | 300 m |
| Rare | 60 | 600 m |
| Deep Cut | 85 | 850 m |
| One in a Krillion (one per prompt) | 100 | 1,000 m |

A perfect dive scores 700 and reaches the trench floor at 7,000 m.

## Modes

- **Daily dive** (`/`): same prompts for everyone, resets at midnight New York time, one attempt, streaks.
- **Unlimited** (`/unlimited/classic`): seven random prompts, as often as you like.
- **Archive** (`/archive`): replay any past daily dive (doesn't affect your streak).

## Running

```bash
npm install
npm run dev
```

Set `KRILLION_SECRET` (any long random string) in production; it signs round receipts and answer-sheet tokens.

## How it fits together

- `data/prompts/*.json` — the prompt bank: each prompt has its answers, tiers and aliases.
- `lib/server/bank.ts` — loads the bank, matches answers (normalising case, accents, punctuation, plurals; typo-tolerant), and schedules each day's seven prompts.
- `app/api/*` — `today`, `archive/[day]`, `unlimited` serve prompt sets; `submit` scores an answer (or suggests a spelling); `complete` checks round receipts and returns your standing; `answers` reveals the full answer sheet after a dive; `answer-popularity` counts picks.
- `lib/client/engine.ts` — the canvas ocean, camera and every sink/landing effect.
- `app/components/DiveGame.tsx` — the round state machine (intro → 3 s preview → 25 s answering → sink → next).

Score distributions and pick counts live in memory (`lib/server/store.ts`), so they reset when the server restarts. Swap that file for a database to keep them.

## Adding prompts

Add an entry to any file in `data/prompts/`:

```json
{
  "id": "unique-slug",
  "text": "Name a …",
  "answers": [{ "a": "Answer", "t": "plankton", "alias": ["Other spelling"] }]
}
```

Each prompt needs exactly one `krillion` answer. Tiers: `plankton`, `tooclever`, `schooler`, `rare`, `deepcut`, `krillion`.
