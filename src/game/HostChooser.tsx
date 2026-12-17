// Passcodes belong to Question Sets: hosting a Battle with one, or editing one, needs its passcode.
// /host shows the chooser below until this device has unlocked the Question Set in play.
import { useState, type FormEvent } from 'react';
import { Link } from 'react-router';
import { hashPasscode, isComplete, isUnlocked, rememberUnlock, writtenCount, type QuestionSet } from './questions';
import { QUESTIONS_PER_BATTLE, chooseSet, inProgress, type FontaineGame } from './rules';
import { ART } from './useFontaine';

/** Asks for a passcode; with `settingNew`, chooses one. Calls back with its hash once it's right. */
export function PasscodeForm({
  prompt, settingNew, expected, submitLabel, onUnlock, onCancel,
}: {
  prompt: string;
  settingNew?: boolean;
  expected?: string;
  submitLabel: string;
  onUnlock: (hash: string) => void;
  onCancel?: () => void;
}) {
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (code.trim().length < 3) return setError('Use at least 3 characters.');
    const hash = await hashPasscode(code);
    if (!settingNew && hash !== expected) return setError('Wrong passcode.');
    onUnlock(hash);
  };
  return (
    <form className="fb-passcode" onSubmit={submit}>
      <label>
        {prompt}
        <input type="password" value={code} onChange={(e) => setCode(e.target.value)} autoFocus />
      </label>
      <span className="fb-passcode-buttons">
        <button type="submit">{submitLabel}</button>
        {onCancel && <button type="button" className="ghost" onClick={onCancel}>Cancel</button>}
      </span>
      {error && <p className="fb-error">{error}</p>}
    </form>
  );
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/** "16 Dec 2026" as a number to sort by. */
const dateValue = (date: string) => {
  const [d, m, y] = date.split(' ');
  return Number(y) * 10_000 + MONTHS.indexOf(m) * 100 + Number(d);
};

/** Unplayed first (oldest first), then Played (most recently played first), then the ones not finished yet. */
export function hostingOrder(sets: QuestionSet[], playedSets: Record<string, string>): QuestionSet[] {
  const ready = sets.filter(isComplete);
  const unplayed = ready.filter((s) => !playedSets[s.id]).sort((a, b) => a.createdAt - b.createdAt);
  const played = ready.filter((s) => playedSets[s.id]).sort((a, b) => dateValue(playedSets[b.id]) - dateValue(playedSets[a.id]) || a.createdAt - b.createdAt);
  const drafts = sets.filter((s) => !isComplete(s)).sort((a, b) => a.createdAt - b.createdAt);
  return [...unplayed, ...played, ...drafts];
}

/**
 * The Host chooses a Question Set and enters its passcode. With a Battle going, they can instead
 * take control of it with its own Question Set's passcode, or end it and start another Question Set.
 */
export function HostChooser({
  game, sets, act, onDone, onCancel,
}: {
  game: FontaineGame;
  sets: QuestionSet[];
  act: (rule: (g: FontaineGame) => FontaineGame | string) => Promise<string | null>;
  onDone: () => void;
  onCancel?: () => void;
}) {
  const [picked, setPicked] = useState<string | null>(null);
  const [error, setError] = useState('');
  const current = sets.find((s) => s.id === game.setId);
  const going = inProgress(game) && !!current;

  const host = async (set: QuestionSet) => {
    if (going && set.id !== game.setId) {
      const ok = window.confirm(`A Battle with ${game.setName} is at Question ${game.questionNumber}/${QUESTIONS_PER_BATTLE}. End it and start ${set.name}? Every Stash goes back to 0.`);
      if (!ok) return;
    }
    if (set.id !== game.setId || game.step === 'final') {
      const refusal = await act((g) => chooseSet(g, set.id, set.name));
      if (refusal && refusal !== 'No change.') return setError(refusal);
    }
    onDone();
  };
  const unlockThen = (set: QuestionSet) => (hash: string) => {
    rememberUnlock(set.id, hash);
    setPicked(null);
    host(set);
  };

  return (
    <main className="fb-chooser">
      <header>
        <img src={ART.emblem} alt="" width={64} />
        <h1>Fontaine Betting Battle: Host</h1>
      </header>

      {going && current && (
        <section className="fb-chooser-going">
          <p>
            A Battle with <strong>{game.setName}</strong> is at Question {game.questionNumber}/{QUESTIONS_PER_BATTLE}.
          </p>
          {isUnlocked(current) ? (
            <button onClick={onDone}>Back to the Battle</button>
          ) : (
            <PasscodeForm
              prompt={`Enter the passcode for ${current.name} to take control.`}
              expected={current.passcodeHash}
              submitLabel="Take control"
              onUnlock={(hash) => {
                rememberUnlock(current.id, hash);
                onDone();
              }}
            />
          )}
          <p className="fb-dim">Or end it early and start a Battle with another Question Set:</p>
        </section>
      )}

      <h2>Choose a Question Set</h2>
      {game.players.length > 0 && <p className="fb-dim">Players here: {game.players.map((p) => p.name).join(', ')}</p>}
      {error && <p className="fb-error">{error}</p>}
      <ul className="fb-set-list">
        {hostingOrder(sets, game.playedSets).map((set) => {
          const complete = isComplete(set);
          const played = game.playedSets[set.id];
          const isCurrent = set.id === game.setId && game.step !== 'final';
          return (
            <li key={set.id} className={`fb-set ${complete ? '' : 'fb-set-draft'} ${played ? 'fb-set-played' : ''}`}>
              <button className="fb-set-pick" disabled={!complete || (going && isCurrent)} onClick={() => (isUnlocked(set) ? host(set) : setPicked(set.id))}>
                <span className="fb-set-name">{set.name}</span>
                {!complete && <span className="fb-dim">{writtenCount(set)}/{QUESTIONS_PER_BATTLE} written</span>}
                {played && <span className="fb-played-tag">Played {played}</span>}
                {isCurrent && <span className="fb-on-tv">{going ? 'In play now' : 'Chosen'}</span>}
              </button>
              {picked === set.id &&
                (set.passcodeHash ? (
                  <PasscodeForm
                    prompt={`Passcode for ${set.name}`}
                    expected={set.passcodeHash}
                    submitLabel={going ? 'End the Battle and host this' : 'Host this Question Set'}
                    onUnlock={unlockThen(set)}
                    onCancel={() => setPicked(null)}
                  />
                ) : (
                  <p className="fb-error">This Question Set has no passcode yet. Open it on the Questions page to set one.</p>
                ))}
            </li>
          );
        })}
        {sets.length === 0 && <li className="fb-dim">No Question Sets yet.</li>}
      </ul>
      <p className="fb-chooser-foot">
        <Link to="/author" className="fb-home">Write a Question Set</Link>
        {onCancel && <button className="ghost" onClick={onCancel}>Cancel</button>}
      </p>
    </main>
  );
}
