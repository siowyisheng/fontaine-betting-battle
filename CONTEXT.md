# Fontaine Betting Battle

A number-guessing and betting game for friends, rethemed around Fontaine from Genshin Impact. Played over voice chat: each Player on their own PC or phone, the Host on their own PC. It still works in one room with the Host's PC on a TV.

Copied from the Fontaine Betting Battle Activity in siowyisheng/big-meet-2026.

## Language

**Player Name**:
The name a person goes by, chosen once per phone or browser.
_Avoid_: username, nickname

**Fontaine Betting Battle**:
The number-guessing and betting game this repository runs, played as Battles.
_Avoid_: Wits & Wagers

**Battle**:
One play-through of one Question Set's 7 Questions, everyone starting at a 0 Stash; the biggest Stash at the end wins, and equal Stashes share the win.
_Avoid_: game (too broad), match

**Player**:
Someone guessing and betting from their own PC or phone. Each gets a color on joining. At most 7 per Battle. Not the Host.
_Avoid_: Contestant

**Host**:
The person who moves the Battle from one step to the next, from their own PC, using a Question Set's passcode. Anyone with another Question Set's passcode can end a Battle early and start a new one with that set. Not a Player, and never plays (they usually wrote the Questions). Nothing moves on a timer.

**Lobby**:
The wait before a Battle's first Question. Players join here, and can change their Player Name or leave.

**Question Set**:
A Name, exactly 7 Questions in order, and a passcode chosen by whoever created it. Its passcode is needed to edit it, delete it, or host a Battle with it. One can be saved half-written, but only a complete one (all 7 Questions written) can be hosted.
_Avoid_: Quiz, deck, round

**Question**:
A text question in a Question Set, written ahead of time on the authoring page, usually with its Answer and optionally a Source. One written without an Answer gets it from the Host at the reveal.
_Avoid_: Clue

**Source**:
An optional note on a Question saying where its Answer comes from, shown at the reveal.

**Played**:
A Question Set whose Battle reached Final Results. Played Question Sets can still be hosted; they are listed after unplayed ones when choosing. Can be marked unplayed again by hand. A Battle ended early does not make its Question Set Played.

**Replacement Question**:
A Question the Host types on the spot to use instead of the one on screen, before Guesses are shown. It has no Answer until the Host enters one at the reveal, and is not saved into the Question Set. There is no skipping a Question without replacing it.

**Answer**:
The true number for a Question: a whole number from 0 to 1 billion. Hidden until the reveal. A Question with no Answer yet (written without one, or a Replacement Question) gets it from the Host at the reveal; it is not saved back to the authoring page.
_Avoid_: Response, solution

**Guess**:
The number one Player enters on their phone for a Question: a whole number from 0 to 1 billion.
_Avoid_: answer (that is the true number)

**Slot**:
One space on the betting board. It holds a Guess, or several Players' identical Guesses, and pays more the further it is from the middle. The leftmost Slot, **Smaller than all**, holds no Guess and wins when every Guess is over the Answer.
_Avoid_: space, column

**Odds**:
What a Slot pays: 2:1 in the middle, then 3:1, 4:1 and 5:1 going outward; Smaller than all pays 6:1.

**Bet Marker**:
One of the two free markers each Player places on Slots every Question, in the Player's color. Markers always come back after the Question; Mora can be stacked on one.
_Avoid_: chip (that is Mora), token

**Mora Chip**:
How Mora stacked on a Bet Marker is shown on the board: piles of chips worth 1M, 5M, 25M, 100M and 500M, the fewest that make the amount. The board never shows a Bet's Mora as a number.
_Avoid_: coin, token

**Bet**:
A Bet Marker on a Slot, plus any Mora stacked on it.
_Avoid_: wager (fine in speech, but Bet in the app)

**Winning Slot**:
The Slot holding the closest Guess that is not over the Answer; Smaller than all if every Guess is over.

**Stash**:
A Player's Mora total, shown on the board at all times. Starts at 0 each Battle. Rises from Bets on the Winning Slot and from having written the winning Guess; falls by Mora lost on other Slots. Once the Battle ends, it is that Player's Score.
_Avoid_: money, bank; score while the Battle is still going

**Score**:
A Player's Stash at the end of a Battle, as shown at Final Results.

**Record Score**:
The biggest Score of any Battle ever, with the Player Name and the date it was set. Only beaten by a bigger Score, not matched; Players who tie above it share it. Shown in the Lobby and at Final Results.
_Avoid_: high score, best Stash

**Bonk**:
A nudge to hurry a Player who is holding up the Battle: one who hasn't sent a Guess yet while Guesses are being collected, or hasn't placed both Bet Markers while Bets are open. Any Player or the Host can Bonk anyone else, as often as they like. Everyone sees who was Bonked, but not who Bonked them.
_Avoid_: poke, nudge, ping

## Relationships

- Everyone sees the same board: every Guess once shown, every Bet as it is placed, every Stash
- The Host can remove a Player at any time; a removed Player's Stash leaves with them
- A Player may put both Bet Markers on any Slots, including the same Slot or someone else's Guess
- A Bet can only stack Mora the Player has in their Stash
- A Bet changed after the Host locks Bets does not count; the Bet the game had at the lock does
- A Battle ended early, to start another Question Set, changes no Record Score and makes nothing Played
