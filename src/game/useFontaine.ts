import { useCallback, useEffect, useRef, useState } from 'react';
import { readSharedDoc, useSharedDoc } from '../shared/sharedDoc';
import { addBonk, newlyBonked, type BonkDoc } from './bonks';
import { migrateLegacy, type LegacyQuestionsDoc, type QuestionSetsDoc } from './questions';
import { canBeBonked, newFontaineGame, upgrade, type FontaineGame } from './rules';

/** The live Battle, shared by the TV and every Player's phone. */
export function useFontaineGame(pollMs = 600) {
  const { doc, loaded, storage, update } = useSharedDoc<FontaineGame>('fontaine', pollMs);
  useEffect(() => {
    if (loaded && !doc) update((d) => d ?? newFontaineGame());
  }, [loaded, doc, update]);
  const act = useCallback(
    (rule: (game: FontaineGame, now: number) => FontaineGame | string) =>
      update((d, now) => (d ? rule(upgrade(d), now) : 'No game yet.')),
    [update],
  );
  return { game: doc && upgrade(doc), storage, act };
}

/** Every Question Set. The first time, they are made from the Questions saved before Question Sets. */
export function useQuestionSets(pollMs = 5000) {
  const { doc, loaded, update } = useSharedDoc<QuestionSetsDoc>('fontaine-question-sets', pollMs);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!loaded || doc) return;
    // If the old Questions can't be read, try again rather than start without them.
    let retry: ReturnType<typeof setTimeout>;
    readSharedDoc<LegacyQuestionsDoc>('fontaine-questions').then(
      (legacy) => update((d) => d ?? migrateLegacy(legacy, Date.now())),
      () => (retry = setTimeout(() => setAttempt((n) => n + 1), 3000)),
    );
    return () => clearTimeout(retry);
  }, [loaded, doc, update, attempt]);
  return { sets: doc?.sets ?? null, update };
}

export const MORA_ICON = '/art/mora.webp';
export const ART = {
  emblem: '/art/emblem.webp',
  furina: '/art/furina.webp',
  neuvillette: '/art/neuvillette.webp',
  opera: '/art/opera.webp',
};

export const SHAKE_MS = 500;

export interface Bonks {
  /** Device ids whose card is shaking right now. */
  shaking: Set<string>;
  /** Whether this device may Bonk that Player now (never yourself). */
  canBonk: (deviceId: string) => boolean;
  bonk: (deviceId: string) => void;
}

/** Bonks for everyone in the Battle. `viewerId` is this device (a Player, or the Host). */
export function useBonks(game: FontaineGame | null, viewerId: string): Bonks {
  const { doc, loaded, update } = useSharedDoc<BonkDoc>('fontaine-bonks', 600);
  const seen = useRef<Record<string, number> | null>(null);
  /** Bonks this device made that the server hasn't echoed back yet: they already shook here. */
  const pending = useRef<Record<string, number>>({});
  const timers = useRef<Record<string, ReturnType<typeof setTimeout>>>({});
  const [shaking, setShaking] = useState<Set<string>>(() => new Set());

  const shake = useCallback((id: string) => {
    // Off, then on in the next frame, so a Bonk during a shake restarts it.
    setShaking((s) => {
      const next = new Set(s);
      next.delete(id);
      return next;
    });
    requestAnimationFrame(() => setShaking((s) => new Set(s).add(id)));
    clearTimeout(timers.current[id]);
    timers.current[id] = setTimeout(
      () =>
        setShaking((s) => {
          const next = new Set(s);
          next.delete(id);
          return next;
        }),
      SHAKE_MS + 50,
    );
  }, []);

  useEffect(() => {
    if (!loaded) return;
    const counts = doc?.counts ?? {};
    if (seen.current === null) {
      seen.current = counts; // Don't replay Bonks from before this page opened.
      return;
    }
    for (const id of newlyBonked(seen.current, counts)) {
      const rise = counts[id] - (seen.current[id] ?? 0);
      const mine = Math.min(pending.current[id] ?? 0, rise);
      pending.current[id] = (pending.current[id] ?? 0) - mine;
      if (rise > mine) shake(id);
    }
    seen.current = { ...seen.current, ...counts };
  }, [doc, loaded, shake]);

  useEffect(() => () => Object.values(timers.current).forEach(clearTimeout), []);

  const canBonk = useCallback((id: string) => !!game && id !== viewerId && canBeBonked(game, id), [game, viewerId]);
  const bonk = useCallback(
    (id: string) => {
      if (!canBonk(id)) return;
      pending.current[id] = (pending.current[id] ?? 0) + 1;
      shake(id);
      update((d) => addBonk(d, id)).then((refusal) => {
        if (refusal) pending.current[id] = Math.max(0, (pending.current[id] ?? 0) - 1);
      });
    },
    [canBonk, shake, update],
  );

  return { shaking, canBonk, bonk };
}
