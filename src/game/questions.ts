// Question Sets for Fontaine Betting Battle, all kept in one shared document.
// Which Question Sets are Played lives in the game document, so autosaving here never undoes it.

import { QUESTIONS_PER_BATTLE } from './rules';

export interface AuthoredQuestion {
  id: string;
  text: string;
  /** Whole number from 0 to 1 billion; null means the Host enters it at the reveal. */
  answer: number | null;
  /** Optional Source, shown at the reveal: where the number comes from. */
  source: string;
}

export interface QuestionSet {
  id: string;
  name: string;
  /** SHA-256 of the Question Set's passcode; empty only for a migrated set whose old passcode was never set. */
  passcodeHash: string;
  /** Milliseconds since 1970, for ordering. */
  createdAt: number;
  /** Always exactly 7, in play order. */
  questions: AuthoredQuestion[];
}

export interface QuestionSetsDoc {
  sets: QuestionSet[];
}

/** The document from before Question Sets: one list of Questions under one Host passcode. */
export interface LegacyQuestionsDoc {
  passcodeHash: string;
  questions: AuthoredQuestion[];
}

export const newQuestionId = () => Math.random().toString(36).slice(2, 10);

export const blankQuestion = (): AuthoredQuestion => ({ id: newQuestionId(), text: '', answer: null, source: '' });

export function newQuestionSet(name: string, passcodeHash: string, createdAt: number): QuestionSet {
  return {
    id: newQuestionId(),
    name: name.trim(),
    passcodeHash,
    createdAt,
    questions: Array.from({ length: QUESTIONS_PER_BATTLE }, blankQuestion),
  };
}

export const writtenCount = (set: QuestionSet) => set.questions.filter((q) => q.text.trim()).length;

/** Every Question written: only a complete Question Set can be hosted. */
export const isComplete = (set: QuestionSet) => writtenCount(set) === QUESTIONS_PER_BATTLE;

/**
 * The old single list, split in order into Question Sets of 7 named "Set 1", "Set 2"…, each keeping the old passcode.
 * Questions with no text are dropped; a leftover part-set is padded with blank Questions.
 */
export function migrateLegacy(legacy: LegacyQuestionsDoc | null, now: number): QuestionSetsDoc {
  const written = (legacy?.questions ?? []).filter((q) => q.text.trim());
  const sets: QuestionSet[] = [];
  for (let i = 0; i < written.length; i += QUESTIONS_PER_BATTLE) {
    const chunk = written.slice(i, i + QUESTIONS_PER_BATTLE);
    while (chunk.length < QUESTIONS_PER_BATTLE) chunk.push(blankQuestion());
    sets.push({
      id: newQuestionId(),
      name: `Set ${sets.length + 1}`,
      passcodeHash: legacy?.passcodeHash ?? '',
      createdAt: now + sets.length, // keeps them in list order
      questions: chunk,
    });
  }
  return { sets };
}

export async function hashPasscode(code: string): Promise<string> {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`fontaine-betting-battle:${code.trim()}`));
  return [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

// ---------- Which Question Sets this device has unlocked ----------

const UNLOCK_KEY = 'fontaine:unlocked-sets';

function unlockedHashes(): Record<string, string> {
  try {
    return JSON.parse(localStorage.getItem(UNLOCK_KEY) ?? '{}') ?? {};
  } catch {
    return {};
  }
}

/** Unlocked on this device: the passcode entered here still matches the Question Set's. */
export const isUnlocked = (set: QuestionSet) => !!set.passcodeHash && unlockedHashes()[set.id] === set.passcodeHash;

export function rememberUnlock(setId: string, hash: string) {
  localStorage.setItem(UNLOCK_KEY, JSON.stringify({ ...unlockedHashes(), [setId]: hash }));
}
