import { describe, expect, it } from 'vitest';
import type { AuthoredQuestion } from './questions';
import {
  ODDS, SMALLER_THAN_ALL, adjustStash, markAllUnplayed, setPlayed, finish, join, layOutSlots, lockBets, newBattle, newFontaineGame, parseNumber,
  ranking, replaceQuestion, reveal, setBets, showGuesses, showQuestion, skipQuestion, submitGuess, undo,
  canBeBonked, leave, removePlayer, renamePlayer,
  type FontaineGame,
} from './rules';
import { addBonk, newlyBonked } from './bonks';

function ok(result: FontaineGame | string): FontaineGame {
  if (typeof result === 'string') throw new Error(`Refused: ${result}`);
  return result;
}

const Q = (id: string, answer: number): AuthoredQuestion => ({ id, text: `Question ${id}?`, answer, source: '' });
const QUESTIONS = Array.from({ length: 20 }, (_, i) => Q(`q${i + 1}`, 100));

function withPlayers(...ids: string[]) {
  let g = newFontaineGame();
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
  it('plays unplayed Questions in order; skipping and replacing use them up', () => {
    let g = ok(showQuestion(withPlayers('a'), QUESTIONS));
    expect(g.current?.questionId).toBe('q1');
    g = ok(submitGuess(g, 'a', 5));
    g = ok(skipQuestion(g, QUESTIONS));
    expect(g.current?.questionId).toBe('q2');
    expect(g.guesses).toEqual({});
    expect(g.questionNumber).toBe(1);
    g = ok(replaceQuestion(g, 'How many fish are in the Fountain of Lucine?'));
    expect(g.current).toMatchObject({ questionId: null, answer: null });
    expect(g.played).toEqual(['q1', 'q2']);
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

  it('skips Questions with no text', () => {
    const g = ok(showQuestion(withPlayers('a'), [{ id: 'blank', text: '  ', answer: 5, source: '' }, ...QUESTIONS]));
    expect(g.current?.questionId).toBe('q1');
  });

  it('lets the organiser mark Questions played or unplayed, but not the one in play now', () => {
    let g = ok(showQuestion(withPlayers('a'), QUESTIONS)); // q1 in play
    expect(setPlayed(g, 'q1', false)).toMatch(/in play/);
    g = ok(setPlayed(g, 'q2', true)); // retire q2
    g = ok(reveal(ok(lockBets(ok(showGuesses(ok(submitGuess(g, 'a', 1))))))));
    expect(ok(showQuestion(g, QUESTIONS)).current?.questionId).toBe('q3');
    expect(setPlayed(g, 'q1', false)).toMatch(/in play/); // still on screen until the next Question
  });

  it('keeps a mark when the Host presses Undo afterwards', () => {
    let g = ok(showQuestion(withPlayers('a'), QUESTIONS));
    g = ok(showGuesses(g)); // Undo copy holds played = ['q1']
    g = ok(setPlayed(g, 'q5', true));
    expect(ok(undo(g)).played).toContain('q5');
  });

  it('marks everything unplayed except the Question in play now', () => {
    let g = ok(showQuestion(withPlayers('a'), QUESTIONS));
    g = ok(setPlayed(ok(setPlayed(g, 'q7', true)), 'q8', true));
    expect(ok(markAllUnplayed(g)).played).toEqual(['q1']);
    expect(ok(markAllUnplayed(newFontaineGame(['q1', 'q2']))).played).toEqual([]);
  });

  it('makes a Question unplayed again when Show Question is undone', () => {
    const g = ok(showQuestion(withPlayers('a'), QUESTIONS));
    expect(ok(undo(g)).played).toEqual([]);
  });

  it('ends after 7 Questions; a new Battle takes the next 7 with Stashes at 0', () => {
    let g = withPlayers('a', 'b');
    for (let i = 0; i < 7; i++) g = ok(reveal(toLocked(g, { a: 100 }, { a: [{ slot: 4, mora: 0 }] })));
    expect(showQuestion(g, QUESTIONS)).toMatch(/over/);
    g = ok(finish(g));
    expect(ranking(g.players).map((r) => [r.player.deviceId, r.place])).toEqual([['a', 1], ['b', 2]]);
    g = ok(newBattle(g));
    expect(g.players.map((p) => p.stash)).toEqual([0, 0]);
    expect(ok(showQuestion(g, QUESTIONS)).current?.questionId).toBe('q8');
  });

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
