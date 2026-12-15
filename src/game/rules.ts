// Fontaine Betting Battle: the live game. Every change is a pure function (game, ...) => new game | refusal.
// Amounts of Mora are whole millions, as in Genshin Jeopardy ("3M").

import type { AuthoredQuestion } from './questions';

export const QUESTIONS_PER_BATTLE = 7;
export const MAX_GUESS = 1_000_000_000;
export const MAX_PLAYERS = 7;
export const MARKERS_PER_PLAYER = 2;
export const WINNING_GUESS_BONUS = 3;

/** Odds by Slot index, left to right. Slot 0 is Smaller than all; slot 4 is the middle. */
export const ODDS = [6, 5, 4, 3, 2, 3, 4, 5] as const;
export const SMALLER_THAN_ALL = 0;
const MIDDLE = 4;

/** Player colors, assigned in join order. */
export const PALETTE = ['#ef7a35', '#3fa9f5', '#4fd1a5', '#b07ce8', '#f5b72e', '#ff7fb0', '#9ccb3b'];

export interface Player {
  deviceId: string;
  name: string;
  color: string;
  stash: number;
  /** Joined after Guesses were shown: waits for the next Question. */
  sittingOut: boolean;
}

export type Step =
  | 'lobby' // before the first Question of a Battle
  | 'guessing' // phones enter Guesses
  | 'betting' // board shown; phones place Bets
  | 'locked' // Bets locked, waiting for the reveal
  | 'revealed' // Answer shown, Stashes paid
  | 'final'; // Final Results

export interface CurrentQuestion {
  /** Authored Question id, or null for a Replacement Question. */
  questionId: string | null;
  text: string;
  /** Null when the Question has no Answer yet (written without one, or replaced): the Host enters it at the reveal. */
  answer: number | null;
  source: string;
}

export interface Slot {
  /** Null for Smaller than all and for empty Slots. */
  guess: number | null;
  /** Device ids of the Players who wrote this Guess. */
  by: string[];
}

export interface Bet {
  slot: number;
  /** Mora stacked on the Bet Marker, in millions; 0 for a lone Marker. */
  mora: number;
}

export interface FontaineGame {
  id: string;
  players: Player[];
  /** Authored Question ids already shown in any Battle. Survives New Battle and New Game. */
  played: string[];
  step: Step;
  /** 1–7 once the Battle has started. */
  questionNumber: number;
  current: CurrentQuestion | null;
  guesses: Record<string, number>;
  /** Filled at Show Guesses: always 8 Slots. */
  slots: Slot[];
  bets: Record<string, Bet[]>;
  /** At the reveal: the true number, the Winning Slot and each Player's change in Stash. */
  answer: number | null;
  winningSlot: number | null;
  payouts: Record<string, number>;
  /** Device ids the Host removed: their device says so instead of rejoining on its own. */
  removed: string[];
  /** The game as it was before the last Host step, for Undo. */
  before: Omit<FontaineGame, 'before'> | null;
}

type Result = FontaineGame | string;

const emptySlots = (): Slot[] => ODDS.map(() => ({ guess: null, by: [] }));
const newId = () => Math.random().toString(36).slice(2, 8) + Date.now().toString(36);

export function newFontaineGame(played: string[] = []): FontaineGame {
  return {
    id: newId(),
    players: [],
    played,
    step: 'lobby',
    questionNumber: 0,
    current: null,
    guesses: {},
    slots: emptySlots(),
    bets: {},
    answer: null,
    winningSlot: null,
    payouts: {},
    removed: [],
    before: null,
  };
}

/** The next Battle: same Players and colors, Stashes back to 0, the next unplayed Questions. */
export function newBattle(game: FontaineGame): Result {
  return {
    ...newFontaineGame(game.played),
    removed: game.removed ?? [],
    players: game.players.map((p) => ({ ...p, stash: 0, sittingOut: false })),
  };
}

const snapshot = (game: FontaineGame): Omit<FontaineGame, 'before'> => {
  const { before: _ignored, ...rest } = game;
  return rest;
};
/** A Host step: remembers the game before it for Undo. */
const step = (game: FontaineGame, next: Omit<FontaineGame, 'before'>): FontaineGame => ({ ...next, before: snapshot(game) });

export function undo(game: FontaineGame): Result {
  if (!game.before) return 'Nothing to undo.';
  // Players who joined since keep their seat.
  const known = new Set(game.before.players.map((p) => p.deviceId));
  const joined = game.players.filter((p) => !known.has(p.deviceId)).map((p) => ({ ...p, sittingOut: true }));
  // Removals stand: Undo never brings back a removed Player.
  return { ...game.before, players: [...game.before.players, ...joined], removed: game.removed ?? [], before: null };
}

// ---------- Players ----------

const cleanName = (name: string) => name.trim().slice(0, 24);

/** Joins the Battle (also after being removed). Renaming is renamePlayer, in the Lobby only. */
export function join(game: FontaineGame, deviceId: string, name: string): Result {
  const clean = cleanName(name);
  if (!clean) return 'Enter a name.';
  if (game.players.some((p) => p.deviceId === deviceId)) return 'Already joined.';
  if (game.players.length >= MAX_PLAYERS) return 'The Battle is full.';
  const used = new Set(game.players.map((p) => p.color));
  const color = PALETTE.find((c) => !used.has(c)) ?? PALETTE[game.players.length % PALETTE.length];
  // Before the first Guesses are shown, or while Guesses are open, a newcomer plays this Question.
  const sittingOut = game.step === 'betting' || game.step === 'locked' || game.step === 'revealed';
  return {
    ...game,
    removed: (game.removed ?? []).filter((id) => id !== deviceId),
    players: [...game.players, { deviceId, name: clean, color, stash: 0, sittingOut }],
  };
}

export function renamePlayer(game: FontaineGame, deviceId: string, name: string): Result {
  if (game.step !== 'lobby') return 'You can change your name before the first Question.';
  const clean = cleanName(name);
  if (!clean) return 'Enter a name.';
  const player = game.players.find((p) => p.deviceId === deviceId);
  if (!player) return 'Join first.';
  if (player.name === clean) return 'No change.';
  return { ...game, players: game.players.map((p) => (p === player ? { ...p, name: clean } : p)) };
}

/** Drops a Player from the game, the Undo copy included, so Undo never brings them back. */
function without(game: Omit<FontaineGame, 'before'>, deviceId: string): Omit<FontaineGame, 'before'> {
  const { [deviceId]: _guess, ...guesses } = game.guesses;
  const { [deviceId]: _bets, ...bets } = game.bets;
  return {
    ...game,
    players: game.players.filter((p) => p.deviceId !== deviceId),
    guesses,
    bets,
    slots: game.slots.map((s) => ({ ...s, by: s.by.filter((id) => id !== deviceId) })),
  };
}

/** A Player leaves the Lobby, giving up their color and place. */
export function leave(game: FontaineGame, deviceId: string): Result {
  if (game.step !== 'lobby') return 'You can only leave before the first Question.';
  if (!game.players.some((p) => p.deviceId === deviceId)) return 'Not in the Battle.';
  return { ...without(game, deviceId), before: game.before && without(game.before, deviceId) };
}

/** The Host removes a Player at any time; their Stash leaves with them. */
export function removePlayer(game: FontaineGame, deviceId: string): Result {
  if (!game.players.some((p) => p.deviceId === deviceId)) return 'No such Player.';
  return {
    ...without(game, deviceId),
    removed: [...(game.removed ?? []).filter((id) => id !== deviceId), deviceId],
    before: game.before && without(game.before, deviceId),
  };
}

/** A Player holding up the Battle: no Guess yet while Guessing, or fewer than both Bet Markers placed while Betting. */
export function canBeBonked(game: FontaineGame, deviceId: string): boolean {
  const player = game.players.find((p) => p.deviceId === deviceId);
  if (!player || player.sittingOut) return false;
  if (game.step === 'guessing') return !(deviceId in game.guesses);
  if (game.step === 'betting') return (game.bets[deviceId] ?? []).length < MARKERS_PER_PLAYER;
  return false;
}

export function adjustStash(game: FontaineGame, deviceId: string, delta: number): Result {
  if (!game.players.some((p) => p.deviceId === deviceId)) return 'No such Player.';
  return { ...game, players: game.players.map((p) => (p.deviceId === deviceId ? { ...p, stash: p.stash + delta } : p)) };
}

// ---------- Questions ----------

/** Any Question with text can be played; one without an Answer gets it from the Host at the reveal. */
const isPlayable = (q: AuthoredQuestion) => q.text.trim() !== '';

export function nextUnplayed(questions: AuthoredQuestion[], played: string[]): AuthoredQuestion | undefined {
  return questions.find((q) => isPlayable(q) && !played.includes(q.id));
}

const asCurrent = (q: AuthoredQuestion): CurrentQuestion => ({ questionId: q.id, text: q.text.trim(), answer: q.answer, source: q.source.trim() });

const freshQuestion = {
  guesses: {},
  slots: emptySlots(),
  bets: {},
  answer: null,
  winningSlot: null,
  payouts: {},
};

/** Show Question (also Next Question): the next unplayed Question, now Played. */
export function showQuestion(game: FontaineGame, questions: AuthoredQuestion[]): Result {
  if (game.step !== 'lobby' && game.step !== 'revealed') return 'Finish this Question first.';
  if (game.questionNumber >= QUESTIONS_PER_BATTLE) return 'The Battle is over.';
  const q = nextUnplayed(questions, game.played);
  if (!q) return 'No unplayed Questions left.';
  return step(game, {
    ...snapshot(game),
    ...freshQuestion,
    step: 'guessing',
    questionNumber: game.questionNumber + 1,
    current: asCurrent(q),
    played: [...game.played, q.id],
    players: game.players.map((p) => ({ ...p, sittingOut: false })),
  });
}

/** Skip: the Question on screen stays Played and the next unplayed one takes its place. */
export function skipQuestion(game: FontaineGame, questions: AuthoredQuestion[]): Result {
  if (game.step !== 'guessing') return 'You can only skip before the Guesses are shown.';
  const q = nextUnplayed(questions, game.played);
  if (!q) return 'No unplayed Questions left.';
  return step(game, { ...snapshot(game), ...freshQuestion, current: asCurrent(q), played: [...game.played, q.id] });
}

/** Replace: a Question typed on the spot. Its Answer is entered at the reveal. */
export function replaceQuestion(game: FontaineGame, text: string): Result {
  if (game.step !== 'guessing') return 'You can only replace before the Guesses are shown.';
  const clean = text.trim();
  if (!clean) return 'Type the new Question.';
  return step(game, { ...snapshot(game), ...freshQuestion, current: { questionId: null, text: clean, answer: null, source: '' } });
}

/** The authored Question in play right now, if any. */
export const onTvNow = (game: FontaineGame) =>
  game.step === 'lobby' || game.step === 'final' ? null : (game.current?.questionId ?? null);

/** The organiser marks a Question Played (to retire it) or unplayed (to use it again). */
export function setPlayed(game: FontaineGame, questionId: string, played: boolean): Result {
  if (onTvNow(game) === questionId) return 'That Question is in play now.';
  const isPlayed = game.played.includes(questionId);
  if (isPlayed === played) return 'No change.';
  const apply = (list: string[]) => (played ? [...list.filter((id) => id !== questionId), questionId] : list.filter((id) => id !== questionId));
  // Also change the Undo copy, so the Host's Undo never brings the old mark back.
  return { ...game, played: apply(game.played), before: game.before && { ...game.before, played: apply(game.before.played) } };
}

/** Every Question unplayed again, except the one in play now. */
export function markAllUnplayed(game: FontaineGame): Result {
  const keep = onTvNow(game);
  const apply = (list: string[]) => list.filter((id) => id === keep);
  if (game.played.every((id) => id === keep)) return 'No change.';
  return { ...game, played: apply(game.played), before: game.before && { ...game.before, played: apply(game.before.played) } };
}

// ---------- Guesses ----------

export function parseNumber(input: string): number | null {
  const digits = input.replace(/[\s,_]/g, '');
  if (!/^\d+$/.test(digits)) return null;
  const n = Number(digits);
  return n <= MAX_GUESS ? n : null;
}

export function submitGuess(game: FontaineGame, deviceId: string, guess: number): Result {
  if (game.step !== 'guessing') return 'Guesses are closed.';
  const player = game.players.find((p) => p.deviceId === deviceId);
  if (!player) return 'Join first.';
  if (player.sittingOut) return 'You join at the next Question.';
  if (!Number.isInteger(guess) || guess < 0 || guess > MAX_GUESS) return 'Enter a whole number from 0 to 1 billion.';
  return { ...game, guesses: { ...game.guesses, [deviceId]: guess } };
}

/**
 * Lays the Guesses out on the 8 Slots: different Guesses sorted low to high and centred on the
 * middle (2:1) Slot. With an even count, the middle Slot stays empty and they sit either side.
 */
export function layOutSlots(guesses: Record<string, number>): Slot[] {
  const slots = emptySlots();
  const distinct = [...new Set(Object.values(guesses))].sort((a, b) => a - b).slice(0, ODDS.length - 1);
  const k = distinct.length;
  const positions =
    k % 2 === 1
      ? distinct.map((_, i) => MIDDLE - (k - 1) / 2 + i)
      : distinct.map((_, i) => (i < k / 2 ? MIDDLE - k / 2 + i : MIDDLE + 1 + (i - k / 2)));
  distinct.forEach((guess, i) => {
    slots[positions[i]] = { guess, by: Object.keys(guesses).filter((id) => guesses[id] === guess) };
  });
  return slots;
}

export function showGuesses(game: FontaineGame): Result {
  if (game.step !== 'guessing') return 'Not taking Guesses.';
  return step(game, { ...snapshot(game), step: 'betting', slots: layOutSlots(game.guesses) });
}

// ---------- Bets ----------

export const canBetOn = (slots: Slot[], index: number) =>
  index === SMALLER_THAN_ALL || (index > 0 && index < slots.length && slots[index].guess !== null);

export function setBets(game: FontaineGame, deviceId: string, bets: Bet[]): Result {
  if (game.step !== 'betting') return 'Bets are closed.';
  const player = game.players.find((p) => p.deviceId === deviceId);
  if (!player) return 'Join first.';
  if (player.sittingOut) return 'You join at the next Question.';
  if (bets.length > MARKERS_PER_PLAYER) return 'You have two Bet Markers.';
  if (bets.some((b) => !canBetOn(game.slots, b.slot))) return 'That Slot is empty.';
  if (bets.some((b) => !Number.isInteger(b.mora) || b.mora < 0)) return 'Stack whole millions of Mora.';
  const stacked = bets.reduce((sum, b) => sum + b.mora, 0);
  if (stacked > Math.max(0, player.stash)) return 'Not enough Mora in your Stash.';
  return { ...game, bets: { ...game.bets, [deviceId]: bets } };
}

export function lockBets(game: FontaineGame): Result {
  if (game.step !== 'betting') return 'Not taking Bets.';
  return step(game, { ...snapshot(game), step: 'locked' });
}

// ---------- Reveal ----------

/** The Slot holding the closest Guess not over the Answer; Smaller than all if every Guess is over. */
export function winningSlot(slots: Slot[], answer: number): number {
  let best = SMALLER_THAN_ALL;
  slots.forEach((s, i) => {
    if (s.guess !== null && s.guess <= answer && (best === SMALLER_THAN_ALL || s.guess > slots[best].guess!)) best = i;
  });
  return best;
}

/** Each Player's change in Stash for one Question. */
export function payoutsFor(game: Pick<FontaineGame, 'players' | 'slots' | 'bets'>, win: number): Record<string, number> {
  const payouts: Record<string, number> = {};
  for (const p of game.players) {
    let change = 0;
    for (const bet of game.bets[p.deviceId] ?? []) {
      if (bet.slot === win) change += ODDS[win] * (bet.mora === 0 ? 1 : bet.mora);
      else change -= bet.mora;
    }
    if (win !== SMALLER_THAN_ALL && game.slots[win].by.includes(p.deviceId)) change += WINNING_GUESS_BONUS;
    payouts[p.deviceId] = change;
  }
  return payouts;
}

/** Reveal Answer. `typedAnswer` is required when the Question has no Answer yet, and ignored otherwise. */
export function reveal(game: FontaineGame, typedAnswer?: number | null): Result {
  if (game.step !== 'locked') return 'Lock the Bets first.';
  const answer = game.current?.answer ?? typedAnswer;
  if (answer === null || answer === undefined || !Number.isInteger(answer) || answer < 0 || answer > MAX_GUESS)
    return 'Enter the Answer: a whole number from 0 to 1 billion.';
  const win = winningSlot(game.slots, answer);
  const payouts = payoutsFor(game, win);
  return step(game, {
    ...snapshot(game),
    step: 'revealed',
    answer,
    winningSlot: win,
    payouts,
    players: game.players.map((p) => ({ ...p, stash: p.stash + (payouts[p.deviceId] ?? 0) })),
  });
}

export function finish(game: FontaineGame): Result {
  if (game.step !== 'revealed' || game.questionNumber < QUESTIONS_PER_BATTLE) return 'Play all 7 Questions first.';
  return step(game, { ...snapshot(game), step: 'final' });
}

// ---------- Display ----------

export const formatMora = (millions: number) => `${millions < 0 ? '−' : ''}${Math.abs(millions)}M`;
export const formatNumber = (n: number) => n.toLocaleString('en-US');

/** Players ranked by Stash, with shared places for equal Stashes. */
export function ranking(players: Player[]): { player: Player; place: number }[] {
  const sorted = [...players].sort((a, b) => b.stash - a.stash);
  return sorted.map((player) => ({ player, place: sorted.findIndex((p) => p.stash === player.stash) + 1 }));
}
