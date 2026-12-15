import { useCallback, useEffect } from 'react';
import { useSharedDoc } from '../shared/sharedDoc';
import { newQuestionSet, type QuestionSet } from './questions';
import { newFontaineGame, type FontaineGame } from './rules';

/** The live Battle, shared by the TV and every Player's phone. */
export function useFontaineGame(pollMs = 600) {
  const { doc, loaded, storage, update } = useSharedDoc<FontaineGame>('fontaine', pollMs);
  useEffect(() => {
    if (loaded && !doc) update((d) => d ?? newFontaineGame());
  }, [loaded, doc, update]);
  const act = useCallback(
    (rule: (game: FontaineGame, now: number) => FontaineGame | string) =>
      update((d, now) => (d ? rule(d, now) : 'No game yet.')),
    [update],
  );
  return { game: doc, storage, act };
}

/** The Host's authored Questions. */
export function useQuestionSet(pollMs = 5000) {
  const { doc, loaded, update } = useSharedDoc<QuestionSet>('fontaine-questions', pollMs);
  useEffect(() => {
    if (loaded && !doc) update((d) => d ?? newQuestionSet());
  }, [loaded, doc, update]);
  return { questionSet: doc, update };
}

export const MORA_ICON = '/art/mora.webp';
export const ART = {
  emblem: '/art/emblem.webp',
  furina: '/art/furina.webp',
  neuvillette: '/art/neuvillette.webp',
  opera: '/art/opera.webp',
};
