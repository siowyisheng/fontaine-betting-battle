# fontaine-betting-battle

A rethemed Wits & Wagers-style number-guessing and betting game for friends, set in Fontaine from Genshin Impact. Played over voice chat: each Player on their own PC or phone, the Host on their own PC. It still works in one room with the Host page on a TV. See `CONTEXT.md` for the vocabulary.

Copied from the Fontaine Betting Battle Activity in siowyisheng/big-meet-2026.

| Path | Who | What |
| --- | --- | --- |
| `/` | Players | The link to send. Enter a name, then Guess and Bet. On a PC the full board sits beside your controls, and you can click a Slot on the board to place a Bet Marker (× on your own Marker picks it up); on a phone you get the same information in one column. Change your name or leave while in the Lobby. Tap a Player who is holding things up to **Bonk** them |
| `/host` | Host | Choose a Question Set (unplayed ones first) and enter its passcode, then run the Battle. Move each step on with the big button (or Space): Show Question, Show Guesses, Lock Bets, Reveal Answer, Next Question, Final Results. Replace the Question while Guesses are open. Undo, New Game, Change Question Set (which can end a Battle early); hover a Stash to adjust it or remove that Player. Anyone holding another Question Set's passcode can end a stuck Battle and start theirs |
| `/author` | Anyone | Question Sets: 7 Questions with whole-number Answers and an optional Source (behind **Add Source**). Whoever creates a Question Set chooses its passcode, which is needed to open, delete or host it. Leave an Answer empty to enter it at the reveal. Mark a Question Set unplayed to play it again |

The Lobby and Final Results show the **Record Score**: the biggest Score of any Battle, with who and when. It starts at 500M by krys on 16 Dec 2026 (`FIRST_RECORD` in `src/game/rules.ts`) and changes only when a Battle reaches Final Results with a bigger Score.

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
3. Redeploy, then open `/author` to create a Question Set (choosing its passcode) and write its Questions. Questions saved before Question Sets existed are split into "Set 1", "Set 2"… the first time a page opens, keeping the old Host passcode. Send Players the site's address; keep `/host` for yourself.

## Editing

- Rules (payouts, Odds, steps, who can be Bonked, the Record Score, Mora Chip values): `src/game/rules.ts`, with tests in `src/game/rules.test.ts`. Bonks are counted in their own shared document (`src/game/bonks.ts`).
- Question Sets and their passcodes: `src/game/questions.ts`; the Host's chooser: `src/game/HostChooser.tsx`.
- Art: `public/art/`. Images are from the Genshin Impact Fandom wiki; all characters and art belong to HoYoverse. Fan use only.
- Player Name: set once per phone (`src/shared/player.ts`).
