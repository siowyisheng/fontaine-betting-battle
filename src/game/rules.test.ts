import { describe, expect, it } from 'vitest';
import type { AuthoredQuestion } from './questions';
import {
  FIRST_RECORD, ODDS, SMALLER_THAN_ALL, adjustStash, chooseSet, finish, formatDate, join, layOutSlots, lockBets, newBattle, newFontaineGame,
  newGame, parseNumber, ranking, replaceQuestion, reveal, setBets, setSetPlayed, showGuesses, showQuestion, submitGuess, toChips, undo,
  canBeBonked, leave, removePlayer, renamePlayer, upgrade,
  type FontaineGame,
} from './rules';
import { addBonk, newlyBonked } from './bonks';
import { isComplete, migrateLegacy, newQuestionSet } from './questions';

function ok(result: FontaineGame | string): FontaineGame {
  if (typeof result === 'string') throw new Error(`Refused: ${result}`);
  return result;
}

const Q = (id: string, answer: number): AuthoredQuestion => ({ id, text: `Question ${id}?`, answer, source: '' });
const QUESTIONS = Array.from({ length: 7 }, (_, i) => Q(`q${i + 1}`, 100));

function withPlayers(...ids: string[]) {
  let g = ok(chooseSet(newFontaineGame(), 'set1', 'Hydro Trivia'));
  for (const id of ids) g = ok(join(g, id, id.toUpperCase()));
  return g;
}

const stash = (g: FontaineGame, id: string) => g.players.find((p) => p.deviceId === id)!.stash;

/** Plays one Question from 'lobby' or 'revealed' to 'locked'. */
function toLocked(g: FontaineGame, guesses: Record<string, number>, bets: Record<string, { slot: number; mora: number }[]> = {}, questions = QUESTIONS) {
  g = ok(showQuestion(g, questions));
  for (const [id, n] of Object.entries(guesses)) g = ok(submitGuess(g, id, n));
  g = ok(showGuesses(g));
  for (const [id, b] of Object.entries(bets)) g = ok(setBets(g, id, b));
  return ok(lockBets(g));
}

describe('laying out the Slots', () => {
  const guessesAt = (slots: ReturnType<typeof layOutSlots>) => slots.map((s) => s.guess);

  it('centres an odd number of different Guesses on the middle 2:1 Slot', () => {
    expect(guessesAt(layOutSlots({ a: 30, b: 10, c: 20 }))).toEqual([null, null, null, 10, 20, 30, null, null]);
    expect(guessesAt(layOutSlots({ a: 5, b: 4, c: 3, d: 2, e: 1 }))).toEqual([null, null, 1, 2, 3, 4, 5, null]);
  });

  it('leaves the middle Slot empty for an even number', () => {
    expect(guessesAt(layOutSlots({ a: 1, b: 2, c: 3, d: 4 }))).toEqual([null, null, 1, 2, null, 3, 4, null]);
    expect(ODDS[4]).toBe(2);
  });

  it('puts identical Guesses in one Slot', () => {
    const slots = layOutSlots({ a: 7, b: 7, c: 9 });
    expect(guessesAt(slots)).toEqual([null, null, null, 7, null, 9, null, null]);
    expect(slots[3].by).toEqual(['a', 'b']);
  });
});

describe('a Question', () => {
  it('pays Odds per lone Marker, Odds times stacked Mora, and the winning-Guess bonus', () => {
    let g = withPlayers('a', 'b', 'c', 'd');
    g = { ...g, players: g.players.map((p) => ({ ...p, stash: 10 })) };
    // Answer 100. Slots: 50 (2) and 90 (3) left of middle, 120 (5) and 200 (6) right.
    g = toLocked(
      g,
      { a: 50, b: 90, c: 120, d: 200 },
      {
        a: [{ slot: 3, mora: 0 }, { slot: 3, mora: 2 }], // both on 90 (3:1)
        b: [{ slot: 2, mora: 4 }], // on 50 (4:1), loses 4
        c: [{ slot: 3, mora: 10 }], // all in on 90
      },
    );
    g = ok(reveal(g));
    expect(g.winningSlot).toBe(3);
    expect(stash(g, 'a')).toBe(10 + 3 + 3 * 2);
    expect(stash(g, 'b')).toBe(10 - 4 + 3); // wrote the winning Guess
    expect(stash(g, 'c')).toBe(10 + 30);
    expect(stash(g, 'd')).toBe(10);
  });

  it('is won by Smaller than all when every Guess is over, with no Guess bonus', () => {
    let g = toLocked(withPlayers('a', 'b'), { a: 500, b: 900 }, { a: [{ slot: SMALLER_THAN_ALL, mora: 0 }] });
    g = ok(reveal(g));
    expect(g.winningSlot).toBe(SMALLER_THAN_ALL);
    expect(stash(g, 'a')).toBe(6);
    expect(stash(g, 'b')).toBe(0);
  });

  it('counts an exact Guess as not over', () => {
    const g = ok(reveal(toLocked(withPlayers('a', 'b'), { a: 100, b: 99 })));
    expect(g.slots[g.winningSlot!].guess).toBe(100);
  });

  it('refuses Bets on empty Slots, a third Marker, or more Mora than the Stash', () => {
    let g = ok(showQuestion(withPlayers('a', 'b'), QUESTIONS));
    g = ok(showGuesses(ok(submitGuess(g, 'a', 10))));
    expect(setBets(g, 'a', [{ slot: 1, mora: 0 }])).toMatch(/empty/);
    expect(setBets(g, 'a', [{ slot: 0, mora: 0 }, { slot: 0, mora: 0 }, { slot: 0, mora: 0 }])).toMatch(/two/);
    expect(setBets(g, 'a', [{ slot: 0, mora: 1 }])).toMatch(/Not enough/);
    expect(ok(setBets(g, 'b', [{ slot: 4, mora: 0 }])).bets.b).toHaveLength(1);
  });

  it('only accepts whole numbers from 0 to 1 billion', () => {
    expect(parseNumber('1,000,000')).toBe(1_000_000);
    expect(parseNumber('1000000001')).toBeNull();
    expect(parseNumber('-3')).toBeNull();
    expect(parseNumber('2.5')).toBeNull();
    const g = ok(showQuestion(withPlayers('a'), QUESTIONS));
    expect(submitGuess(g, 'a', 1.5)).toMatch(/whole number/);
  });
});

describe('Questions and Battles', () => {
  it('plays the chosen Question Set in order; a Replacement Question does not use one up', () => {
    expect(showQuestion(newFontaineGame(), QUESTIONS)).toMatch(/Choose a Question Set/);
    let g = ok(showQuestion(withPlayers('a'), QUESTIONS));
    expect(g.current?.questionId).toBe('q1');
    g = ok(submitGuess(g, 'a', 5));
    g = ok(replaceQuestion(g, 'How many fish are in the Fountain of Lucine?'));
    expect(g.current).toMatchObject({ questionId: null, answer: null });
    expect(g.guesses).toEqual({});
    g = ok(reveal(ok(lockBets(ok(showGuesses(ok(submitGuess(g, 'a', 5)))))), 6));
    expect(ok(showQuestion(g, QUESTIONS)).current?.questionId).toBe('q2');
  });

  it('asks the Host for the Answer of a Replacement Question', () => {
    let g = ok(replaceQuestion(ok(showQuestion(withPlayers('a'), QUESTIONS)), 'Spot question'));
    g = ok(lockBets(ok(showGuesses(ok(submitGuess(g, 'a', 40))))));
    expect(reveal(g)).toMatch(/Enter the Answer/);
    expect(ok(reveal(g, 41)).answer).toBe(41);
  });

  it('plays a Question written without an Answer, asking the Host for it at the reveal', () => {
    const questions = [{ id: 'open', text: 'How many?', answer: null, source: 'Ask Paimon' }, ...QUESTIONS];
    let g = ok(showQuestion(withPlayers('a'), questions));
    expect(g.current).toMatchObject({ questionId: 'open', answer: null });
    g = ok(lockBets(ok(showGuesses(ok(submitGuess(g, 'a', 40))))));
    expect(reveal(g)).toMatch(/Enter the Answer/);
    expect(ok(reveal(g, 50)).winningSlot).toBe(4);
  });

  it('refuses to show a Question that is not written yet', () => {
    expect(showQuestion(withPlayers('a'), [{ id: 'blank', text: '  ', answer: 5, source: '' }, ...QUESTIONS])).toMatch(/Question 1 .* written/);
  });

  it('ends after 7 Questions; New Battle keeps the Players with Stashes at 0 and no Question Set chosen', () => {
    let g = withPlayers('a', 'b');
    for (let i = 0; i < 7; i++) g = ok(reveal(toLocked(g, { a: 100 }, { a: [{ slot: 4, mora: 0 }] })));
    expect(showQuestion(g, QUESTIONS)).toMatch(/over/);
    g = ok(finish(g, '17 Dec 2026'));
    expect(ranking(g.players).map((r) => [r.player.deviceId, r.place])).toEqual([['a', 1], ['b', 2]]);
    g = ok(newBattle(g));
    expect(g.players.map((p) => p.stash)).toEqual([0, 0]);
    expect(g.setId).toBeNull();
  });

  it('lets the Host change the Question Set in the Lobby, or end a Battle early to start another', () => {
    let g = withPlayers('a', 'b');
    g = ok(chooseSet(g, 'set2', 'Pneuma'));
    expect(g).toMatchObject({ step: 'lobby', setId: 'set2', players: [{ deviceId: 'a' }, { deviceId: 'b' }] });
    g = ok(reveal(toLocked(g, { a: 100 }, { a: [{ slot: 4, mora: 0 }] })));
    expect(g.players[0].stash).toBeGreaterThan(0);
    g = ok(chooseSet(g, 'set3', 'Ousia'));
    expect(g).toMatchObject({ step: 'lobby', setId: 'set3', setName: 'Ousia', questionNumber: 0 });
    expect(g.players.map((p) => p.stash)).toEqual([0, 0]);
    expect(g.playedSets).toEqual({}); // ended early: set2 is not Played
  });

  it('New Game clears the Players but keeps the Question Set, the Record Score and Played Question Sets', () => {
    const g = { ...withPlayers('a'), record: { score: 900, names: ['A'], date: '1 Jan 2027' }, playedSets: { old: '1 Jan 2027' } };
    expect(ok(newGame(g))).toMatchObject({ players: [], setId: 'set1', record: { score: 900 }, playedSets: { old: '1 Jan 2027' } });
  });
});

describe('the Record Score and Played Question Sets', () => {
  /** A Battle played to the last reveal, with these Stashes. */
  function lastReveal(stashes: Record<string, number>) {
    let g = withPlayers(...Object.keys(stashes));
    for (let i = 0; i < 7; i++) g = ok(reveal(toLocked(g, { [Object.keys(stashes)[0]]: 1 })));
    return { ...g, players: g.players.map((p) => ({ ...p, stash: stashes[p.deviceId] })) };
  }

  it('starts at 500M by krys on 16 Dec 2026', () => {
    expect(newFontaineGame().record).toEqual({ score: 500, names: ['krys'], date: '16 Dec 2026' });
  });

  it('is beaten only by a bigger Score, at Final Results, and shared by everyone tied on it', () => {
    expect(ok(finish(lastReveal({ a: 500, b: 3 }), '17 Dec 2026'))).toMatchObject({ record: FIRST_RECORD, newRecord: false });
    const g = ok(finish(lastReveal({ a: 620, b: 620, c: 10 }), '17 Dec 2026'));
    expect(g).toMatchObject({ newRecord: true, record: { score: 620, names: ['A', 'B'], date: '17 Dec 2026' } });
    expect(ok(newBattle(g)).record.score).toBe(620);
  });

  it('marks the Question Set Played at Final Results; Undo takes that and a new Record back', () => {
    const g = ok(finish(lastReveal({ a: 700 }), '17 Dec 2026'));
    expect(g.playedSets).toEqual({ set1: '17 Dec 2026' });
    expect(ok(undo(g))).toMatchObject({ playedSets: {}, record: FIRST_RECORD, newRecord: false });
  });

  it('lets a Question Set be marked unplayed or Played by hand, and keeps the mark through Undo', () => {
    let g = ok(finish(lastReveal({ a: 1 }), '17 Dec 2026'));
    g = ok(setSetPlayed(g, 'set1', false, '18 Dec 2026'));
    expect(g.playedSets).toEqual({});
    expect(ok(undo(g)).playedSets).toEqual({});
    expect(setSetPlayed(g, 'set1', false, '18 Dec 2026')).toBe('No change.');
    expect(ok(setSetPlayed(g, 'x', true, '18 Dec 2026')).playedSets).toEqual({ x: '18 Dec 2026' });
  });

  it('fills in a game saved before the Record Score', () => {
    const { record: _r, playedSets: _p, setId: _s, ...old } = newFontaineGame();
    expect(upgrade(old as FontaineGame)).toMatchObject({ record: FIRST_RECORD, playedSets: {}, setId: null });
  });

  it('writes dates like 16 Dec 2026', () => {
    expect(formatDate(new Date(2026, 11, 16))).toBe('16 Dec 2026');
  });
});

describe('Question Sets', () => {
  it('always hold 7 Questions, and can be hosted once all 7 are written', () => {
    const set = newQuestionSet(' Hydro Trivia ', 'hash', 1);
    expect(set).toMatchObject({ name: 'Hydro Trivia', passcodeHash: 'hash' });
    expect(set.questions).toHaveLength(7);
    expect(isComplete(set)).toBe(false);
    expect(isComplete({ ...set, questions: QUESTIONS })).toBe(true);
  });

  it('are made from the old single list in order, 7 at a time, keeping the old passcode', () => {
    const old = [...Array.from({ length: 9 }, (_, i) => Q(`o${i}`, i)), { id: 'blank', text: ' ', answer: null, source: '' }];
    const { sets } = migrateLegacy({ passcodeHash: 'old', questions: old }, 1000);
    expect(sets.map((s) => [s.name, s.passcodeHash, s.questions.length])).toEqual([['Set 1', 'old', 7], ['Set 2', 'old', 7]]);
    expect(sets[0].questions.map((q) => q.id)).toEqual(['o0', 'o1', 'o2', 'o3', 'o4', 'o5', 'o6']);
    expect(sets[1].questions.slice(0, 2).map((q) => q.id)).toEqual(['o7', 'o8']);
    expect(isComplete(sets[1])).toBe(false);
    expect(migrateLegacy(null, 1)).toEqual({ sets: [] });
  });
});

describe('Mora Chips', () => {
  it('show Mora as the fewest chips, biggest first', () => {
    expect(toChips(0)).toEqual([]);
    expect(toChips(37)).toEqual([25, 5, 5, 1, 1]);
    expect(toChips(640)).toEqual([500, 100, 25, 5, 5, 5]);
  });
});

describe('Players', () => {
  it('lets a late Player sit out until the next Question', () => {
    let g = ok(showGuesses(ok(showQuestion(withPlayers('a'), QUESTIONS))));
    g = ok(join(g, 'z', 'Zed'));
    expect(setBets(g, 'z', [{ slot: 0, mora: 0 }])).toMatch(/next Question/);
    g = ok(reveal(ok(lockBets(g))));
    expect(ok(showQuestion(g, QUESTIONS)).players.find((p) => p.deviceId === 'z')!.sittingOut).toBe(false);
  });

  it('shares places for equal Stashes and lets the Host adjust a Stash', () => {
    let g = withPlayers('a', 'b', 'c');
    g = ok(adjustStash(ok(adjustStash(g, 'a', 5)), 'b', 5));
    expect(ranking(g.players).map((r) => r.place)).toEqual([1, 1, 3]);
  });
});

describe('the Lobby, leaving and removal', () => {
  it('lets a Player rename or leave only in the Lobby', () => {
    let g = withPlayers('a', 'b');
    g = ok(renamePlayer(g, 'a', 'Ayaka'));
    expect(g.players[0].name).toBe('Ayaka');
    expect(join(g, 'a', 'Someone else')).toBe('Already joined.');
    g = ok(leave(g, 'b'));
    expect(g.players.map((p) => p.deviceId)).toEqual(['a']);
    const started = ok(showQuestion(g, QUESTIONS));
    expect(renamePlayer(started, 'a', 'New')).toMatch(/before the first Question/);
    expect(leave(started, 'a')).toMatch(/before the first Question/);
  });

  it('removes a Player at any time, with their Guess, Bets and Stash, and Undo keeps them out', () => {
    let g = ok(showQuestion(withPlayers('a', 'b', 'c'), QUESTIONS));
    g = ok(submitGuess(g, 'a', 10));
    g = ok(submitGuess(g, 'b', 10));
    g = ok(submitGuess(g, 'c', 20));
    g = ok(showGuesses(g));
    g = ok(setBets(g, 'b', [{ slot: SMALLER_THAN_ALL, mora: 0 }]));
    g = ok(removePlayer(g, 'b'));
    expect(g.players.map((p) => p.deviceId)).toEqual(['a', 'c']);
    expect(g.bets.b).toBeUndefined();
    expect(g.slots.find((s) => s.guess === 10)?.by).toEqual(['a']);
    expect(g.removed).toEqual(['b']);
    const undone = ok(undo(g));
    expect(undone.players.map((p) => p.deviceId)).toEqual(['a', 'c']);
    expect(undone.removed).toEqual(['b']);
    const back = ok(join(undone, 'b', 'B'));
    expect(back.removed).toEqual([]);
    expect(back.players.find((p) => p.deviceId === 'b')?.stash).toBe(0);
  });
});

describe('Bonks', () => {
  it('only hurry Players holding things up', () => {
    let g = ok(showQuestion(withPlayers('a', 'b'), QUESTIONS));
    expect(canBeBonked(g, 'a')).toBe(true);
    g = ok(submitGuess(g, 'a', 5));
    expect(canBeBonked(g, 'a')).toBe(false);
    g = ok(submitGuess(g, 'b', 9));
    g = ok(showGuesses(g));
    expect(canBeBonked(g, 'a')).toBe(true);
    g = ok(setBets(g, 'a', [{ slot: SMALLER_THAN_ALL, mora: 0 }]));
    expect(canBeBonked(g, 'a')).toBe(true);
    g = ok(setBets(g, 'a', [{ slot: SMALLER_THAN_ALL, mora: 0 }, { slot: SMALLER_THAN_ALL, mora: 0 }]));
    expect(canBeBonked(g, 'a')).toBe(false);
    expect(canBeBonked(ok(lockBets(g)), 'b')).toBe(false);
    expect(canBeBonked(g, 'nobody')).toBe(false);
  });

  it('count up per Player and report who was newly Bonked', () => {
    const d = addBonk(addBonk(addBonk(null, 'a'), 'a'), 'b');
    expect(d.counts).toEqual({ a: 2, b: 1 });
    expect(newlyBonked({ a: 1, b: 1 }, d.counts)).toEqual(['a']);
  });
});
