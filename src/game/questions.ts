// The Host's authored Questions for Fontaine Betting Battle, kept in their own shared document.
// Which ones are Played lives in the game document, so autosaving here never undoes it.

export interface AuthoredQuestion {
  id: string;
  text: string;
  /** Whole number from 0 to 1 billion; null means the Host enters it at the reveal. */
  answer: number | null;
  /** Optional note shown at the reveal, e.g. where the number comes from. */
  source: string;
}

export interface QuestionSet {
  /** SHA-256 of the authoring passcode; empty until the first visit sets one. */
  passcodeHash: string;
  questions: AuthoredQuestion[];
}

export const newQuestionId = () => Math.random().toString(36).slice(2, 10);

export const blankQuestion = (): AuthoredQuestion => ({ id: newQuestionId(), text: '', answer: null, source: '' });

export const newQuestionSet = (): QuestionSet => ({ passcodeHash: '', questions: [blankQuestion()] });

export async function hashPasscode(code: string): Promise<string> {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`fontaine-betting-battle:${code.trim()}`));
  return [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, '0')).join('');
}
