# fontaine-betting-battle

A rethemed Wits & Wagers-style number-guessing and betting game for friends, set in Fontaine from Genshin Impact. One laptop shows the board on a TV; each Player guesses and bets from their phone. See `CONTEXT.md` for the vocabulary.

Copied from the Fontaine Betting Battle Activity in siowyisheng/big-meet-2026.

| Path | What |
| --- | --- |
| `/` | TV, for the laptop on the TV. The Host moves each step on with the big button (or Space): Show Question, Show Guesses, Lock Bets, Reveal Answer, Next Question. Skip or Replace the Question while Guesses are open. Undo, New Game, and hover a Stash to adjust it |
| `/play` | Phones: enter a Guess, then place two Bet Markers and stack Mora on them |
| `/author` | Write the Questions and their whole-number Answers, behind a passcode (the first visit sets it). Leave an Answer empty to have the Host enter it at the reveal. Each Battle plays the next 7 unplayed Questions, top to bottom; mark Questions played or unplayed here |

## Develop

```bash
npm install
npm run dev     # http://localhost:5173
npm test
```

`npm run dev` also serves `/api`. Without the Upstash variables set, the API answers "no store configured" and every page falls back to saving in the browser, so the pages only sync between tabs of one browser. To sync real devices locally, put `KV_REST_API_URL` and `KV_REST_API_TOKEN` for your Upstash database in your shell environment before `npm run dev`.

## Deploy on Vercel

1. Import this repository in Vercel. It detects Vite; no settings to change.
2. In the project, open **Storage** → **Create Database** → **Upstash for Redis** (free plan) and connect it to the project. This adds the `KV_REST_API_URL` and `KV_REST_API_TOKEN` environment variables.
3. Redeploy, then open `/author` to set the passcode and write the Questions.

## Editing

- Rules (payouts, Odds, steps): `src/game/rules.ts`, with tests in `src/game/rules.test.ts`.
- Art: `public/art/`. Images are from the Genshin Impact Fandom wiki; all characters and art belong to HoYoverse. Fan use only.
- Player Name: set once per phone (`src/shared/player.ts`).
