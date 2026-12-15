// Bonks: nudges to hurry a Player holding up the Battle. Kept apart from the game document,
// so a flurry of Bonks never competes with Guesses and Bets for saves.
// Each Player's count only goes up; a device shakes a Player's card when their count rises.

export interface BonkDoc {
  /** Device id -> Bonks received so far. */
  counts: Record<string, number>;
}

export const newBonkDoc = (): BonkDoc => ({ counts: {} });

export function addBonk(doc: BonkDoc | null, target: string): BonkDoc {
  const counts = doc?.counts ?? {};
  return { counts: { ...counts, [target]: (counts[target] ?? 0) + 1 } };
}

/** Device ids whose count rose since `seen`. */
export function newlyBonked(seen: Record<string, number>, now: Record<string, number>): string[] {
  return Object.keys(now).filter((id) => (now[id] ?? 0) > (seen[id] ?? 0));
}
