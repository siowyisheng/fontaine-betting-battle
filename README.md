# fontaine-betting-battle

A rethemed Wits & Wagers-style number-guessing and betting game for friends, set in Fontaine from Genshin Impact. Played over voice chat: each Player on their own PC or phone, the Host on their own PC. It still works in one room with the Host page on a TV. See `CONTEXT.md` for the vocabulary.

Copied from the Fontaine Betting Battle Activity in siowyisheng/big-meet-2026.

| Path | Who | What |
| --- | --- | --- |
| `/` | Players | The link to send. Enter a name, then Guess and Bet. On a PC the full board sits beside your controls; on a phone you get the same information in one column. Change your name or leave while in the Lobby. Tap a Player who is holding things up to **Bonk** them |
| `/host` | Host | The board and the Host's buttons, behind the Host passcode. Move each step on with the big button (or Space): Show Question, Show Guesses, Lock Bets, Reveal Answer, Next Question. Skip or Replace the Question while Guesses are open. Undo, New Game; hover a Stash to adjust it or remove that Player |
| `/author` | Host | Write the Questions and their whole-number Answers, behind the same passcode (the first visit to either Host page sets it). Leave an Answer empty to enter it at the reveal. Each Battle plays the next 7 unplayed Questions, top to bottom |

## Develop

```bash
npm install
npm run dev     # http://localhost:5173
npm test
```

`npm run dev` also serves `/api`. Without the Upstash variables set, the API answers "no store configured" and every page falls back to saving in the browser, so the pages only sync between tabs of one browser. To sync real devices locally, put `KV_REST_API_URL` and `KV_REST_API_TOKEN` for your Upstash database in your shell environment before `npm run dev`.

## Deploy on Vercel

1. Import this repository in Vercel. It detects Vite; no settings to change.
2. In the project, open **Storage** and connect an **Upstash for Redis** database: a new one, or one you already have (such as the Big Meet site's). This adds the `KV_REST_API_URL` and `KV_REST_API_TOKEN` environment variables. Sharing is safe: every key this game saves starts with `fbb:`.
3. Redeploy, then open `/author` to set the Host passcode and write the Questions. Send Players the site's address; keep `/host` for yourself.

## Editing

- Rules (payouts, Odds, steps, who can be Bonked): `src/game/rules.ts`, with tests in `src/game/rules.test.ts`. Bonks are counted in their own shared document (`src/game/bonks.ts`).
- Art: `public/art/`. Images are from the Genshin Impact Fandom wiki; all characters and art belong to HoYoverse. Fan use only.
- Player Name: set once per phone (`src/shared/player.ts`).
