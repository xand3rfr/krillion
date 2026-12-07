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
- **Unlimited** (`/unlimited/classic`): seven random prompts, as often as you like. Pick a category (mixed, geography, everyday, pop culture, nature); prompts don't repeat until you've seen every one in the category.
- **Archive** (`/archive`): replay any past daily dive (doesn't affect your streak).
- **Themed packs** (`/packs`): fixed, replayable dives of seven prompts on one theme. Sports has 5 dives; its prompts live in `data/packs/sports.json` (grouped into dives of 7 in file order). Add a pack by adding a JSON file, an entry in `lib/game/packs.ts`, and a line in `PACK_PROMPTS` in `lib/server/bank.ts`.

## Deploying on Cloudflare Pages

The site is a static Next.js export (`out/`) plus Pages Functions in `functions/` for the API.

In the Pages project settings:

- **Build command:** `npm run build`
- **Build output directory:** `out`
- **Environment variable:** `KRILLION_SECRET` = any long random string (mark it encrypted). It signs round receipts and answer-sheet tokens; the API returns an error without it.

## Running locally

```bash
npm install
echo "KRILLION_SECRET=local-dev-secret" > .dev.vars
npm run preview
```

`npm run preview` builds the site and serves it with the functions at http://localhost:8788.
`npm run dev` only serves the pages (no API), which is enough for styling work.

## How it fits together

- `data/prompts/*.json` — the prompt bank: each prompt has its answers, tiers and aliases.
- `functions/api/*` — Cloudflare Pages Functions; each one calls a handler in `lib/server/api.ts`.
- `lib/server/bank.ts` — loads the bank, matches answers (normalising case, accents, punctuation, plurals; typo-tolerant), and schedules each day's seven prompts.
- API: `today`, `archive/[day]`, `unlimited` serve prompt sets; `submit` scores an answer (or suggests a spelling); `complete` checks round receipts; `answers` reveals the full answer sheet after a dive.
- `lib/client/engine.ts` — the canvas ocean, camera and every sink/landing effect.
- `app/components/DiveGame.tsx` — the round state machine (intro → 3 s preview → 25 s answering → sink → next).

## Adding prompts

Add an entry to any file in `data/prompts/`:

```json
{
  "id": "unique-slug",
  "text": "Name a …",
  "answers": [{ "a": "Answer", "t": "plankton", "alias": ["Other spelling"] }]
}
```

Each prompt needs exactly one `krillion` answer. New files must also be imported in `lib/server/bank.ts`. Adding prompts reshuffles the daily schedule (including archive dives). Tiers: `plankton`, `tooclever`, `schooler`, `rare`, `deepcut`, `krillion`.

## Multiplayer

`/room` runs head-to-head dives (2–8 players, same 7 prompts, live progress, best score wins). It needs a Cloudflare D1 database bound to the Pages project as `DB`; tables are created automatically. Locally: `npx wrangler pages dev out --d1 DB=krillion-rooms`.
