// Anyone can write a Question Set here. Each one has its own passcode, chosen by whoever creates it,
// which is needed to open it (it shows every Answer), delete it, or host a Battle with it.
import '@fontsource/cinzel/600.css';
import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { PasscodeForm } from './HostChooser';
import { isUnlocked, newQuestionSet, rememberUnlock, writtenCount, type AuthoredQuestion, type QuestionSet } from './questions';
import { QUESTIONS_PER_BATTLE, formatDate, formatNumber, parseNumber, setSetPlayed, type FontaineGame } from './rules';
import { useFontaineGame, useQuestionSets } from './useFontaine';
import './fontaine.css';

type Update = ReturnType<typeof useQuestionSets>['update'];

export function AuthorPage() {
  const { sets, update } = useQuestionSets(10_000);
  const { game, act } = useFontaineGame(10_000);
  const [params, setParams] = useSearchParams();
  const openId = params.get('set');
  const open = (id: string | null) => setParams(id ? { set: id } : {});

  if (!sets || !game) return <div className="fb-loading">Loading the Question Sets…</div>;
  const set = sets.find((s) => s.id === openId);
  if (set && isUnlocked(set))
    return <Editor key={set.id} initial={set} game={game} act={act} update={update} onClose={() => open(null)} />;
  return <SetList sets={sets} game={game} update={update} open={open} />;
}

function SetList({ sets, game, update, open }: { sets: QuestionSet[]; game: FontaineGame; update: Update; open: (id: string) => void }) {
  const [unlocking, setUnlocking] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const sorted = [...sets].sort((a, b) => a.createdAt - b.createdAt);
  return (
    <div className="fb-author">
      <header className="fb-author-top">
        <Link to="/host" className="fb-home">← Host page</Link>
        <h1>Fontaine Betting Battle: Question Sets</h1>
      </header>
      <p className="fb-dim">
        A Question Set is {QUESTIONS_PER_BATTLE} Questions, played in order in one Battle. Its passcode, chosen when you create it,
        opens it here and lets you host it.
      </p>
      <ul className="fb-set-list">
        {sorted.map((set) => {
          const played = game.playedSets[set.id];
          return (
            <li key={set.id} className={`fb-set ${played ? 'fb-set-played' : ''}`}>
              <button className="fb-set-pick" onClick={() => (isUnlocked(set) ? open(set.id) : setUnlocking(set.id))}>
                <span className="fb-set-name">{set.name}</span>
                <span className="fb-dim">{writtenCount(set)}/{QUESTIONS_PER_BATTLE} written</span>
                {played && <span className="fb-played-tag">Played {played}</span>}
                {set.id === game.setId && game.step !== 'final' && <span className="fb-on-tv">{game.step === 'lobby' ? 'Chosen' : 'In play now'}</span>}
              </button>
              {unlocking === set.id && (
                <PasscodeForm
                  prompt={set.passcodeHash ? `Passcode for ${set.name}` : `Choose a passcode for ${set.name}`}
                  settingNew={!set.passcodeHash}
                  expected={set.passcodeHash}
                  submitLabel={set.passcodeHash ? 'Open' : 'Set passcode'}
                  onCancel={() => setUnlocking(null)}
                  onUnlock={async (hash) => {
                    if (!set.passcodeHash) {
                      const refusal = await update((d) => (d ? { sets: d.sets.map((s) => (s.id === set.id && !s.passcodeHash ? { ...s, passcodeHash: hash } : s)) } : 'Not loaded.'));
                      if (refusal) return;
                    }
                    rememberUnlock(set.id, hash);
                    open(set.id);
                  }}
                />
              )}
            </li>
          );
        })}
        {sets.length === 0 && <li className="fb-dim">No Question Sets yet.</li>}
      </ul>
      {creating ? <NewSetForm update={update} open={open} onCancel={() => setCreating(false)} /> : <button onClick={() => setCreating(true)}>New Question Set</button>}
    </div>
  );
}

function NewSetForm({ update, open, onCancel }: { update: Update; open: (id: string) => void; onCancel: () => void }) {
  const [name, setName] = useState('');
  const [error, setError] = useState('');
  return (
    <section className="fb-new-set">
      <h2>New Question Set</h2>
      <label>
        Name
        <input value={name} maxLength={60} placeholder="e.g. Hydro Trivia" onChange={(e) => setName(e.target.value)} autoFocus />
      </label>
      <PasscodeForm
        prompt="Choose its passcode. You need it to edit or host this Question Set, so keep it from the Players."
        settingNew
        submitLabel="Create"
        onCancel={onCancel}
        onUnlock={async (hash) => {
          if (!name.trim()) return setError('Give it a name.');
          const set = newQuestionSet(name, hash, Date.now());
          const refusal = await update((d) => ({ sets: [...(d?.sets ?? []), set] }));
          if (refusal) return setError(refusal);
          rememberUnlock(set.id, hash);
          open(set.id);
        }}
      />
      {error && <p className="fb-error">{error}</p>}
    </section>
  );
}

type SaveState = 'saved' | 'saving' | 'unsaved' | 'error';

interface EditorProps {
  initial: QuestionSet;
  game: FontaineGame;
  act: ReturnType<typeof useFontaineGame>['act'];
  update: Update;
  onClose: () => void;
}

function Editor({ initial, game, act, update, onClose }: EditorProps) {
  const [draft, setDraft] = useState(initial);
  const [saveState, setSaveState] = useState<SaveState>('saved');
  const [error, setError] = useState('');
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const save = (next: QuestionSet) =>
    update((d) => {
      if (!d?.sets.some((s) => s.id === next.id)) return 'This Question Set was deleted.';
      return { sets: d.sets.map((s) => (s.id === next.id ? { ...next, passcodeHash: s.passcodeHash, createdAt: s.createdAt } : s)) };
    });
  const change = (next: QuestionSet) => {
    setDraft(next);
    setSaveState('unsaved');
    clearTimeout(timer.current);
    timer.current = setTimeout(async () => {
      setSaveState('saving');
      const refusal = await save(next);
      setSaveState(refusal ? 'error' : 'saved');
      setError(refusal ?? '');
    }, 700);
  };
  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => saveState !== 'saved' && e.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [saveState]);
  useEffect(() => () => clearTimeout(timer.current), []);

  const questions = draft.questions;
  const setQuestions = (qs: AuthoredQuestion[]) => change({ ...draft, questions: qs });
  const patch = (i: number, p: Partial<AuthoredQuestion>) => setQuestions(questions.map((q, j) => (j === i ? { ...q, ...p } : q)));
  const move = (i: number, by: number) => {
    const qs = [...questions];
    const [q] = qs.splice(i, 1);
    qs.splice(i + by, 0, q);
    setQuestions(qs);
  };

  const played = game.playedSets[draft.id];
  const chosen = game.setId === draft.id && game.step !== 'final';
  const togglePlayed = async () => {
    const refusal = await act((g) => setSetPlayed(g, draft.id, !played, formatDate(new Date())));
    setError(refusal && refusal !== 'No change.' ? refusal : '');
  };
  const remove = async () => {
    if (!window.confirm(`Delete ${draft.name || 'this Question Set'} and all its Questions? This can’t be undone.`)) return;
    clearTimeout(timer.current);
    const refusal = await update((d) => {
      if (!d) return 'Not loaded.';
      return { sets: d.sets.filter((s) => s.id !== draft.id) };
    });
    if (refusal) return setError(refusal);
    onClose();
  };

  return (
    <div className="fb-author">
      <header className="fb-author-top">
        <button className="ghost" onClick={onClose}>← All Question Sets</button>
        <h1>{draft.name || 'Question Set'}</h1>
        <span className={`fb-save fb-save-${saveState}`}>
          {{ saved: 'All changes saved', saving: 'Saving…', unsaved: 'Unsaved changes', error: 'Couldn’t save. Try again.' }[saveState]}
        </span>
      </header>
      <label className="fb-set-name-field">
        Name
        <input value={draft.name} maxLength={60} onChange={(e) => change({ ...draft, name: e.target.value })} />
      </label>
      <p className="fb-dim">
        {writtenCount(draft)}/{QUESTIONS_PER_BATTLE} Questions written: all {QUESTIONS_PER_BATTLE} are needed to host it. They’re played top to bottom.
        Answers are whole numbers from 0 to 1 billion; leave one empty to enter it at the reveal.
      </p>
      <p className="fb-author-mark-all">
        {played && <span className="fb-played-tag">Played {played}</span>}
        {chosen && <span className="fb-on-tv">{game.step === 'lobby' ? 'Chosen for the next Battle' : 'In play now'}</span>}
        <button className="ghost" onClick={togglePlayed}>{played ? 'Mark unplayed' : 'Mark played'}</button>
        <button className="ghost" disabled={chosen} title={chosen ? 'Choose another Question Set on the Host page first' : undefined} onClick={remove}>
          Delete Question Set
        </button>
        {error && <span className="fb-error">{error}</span>}
      </p>

      <ol className="fb-author-list">
        {questions.map((q, i) => (
          <li key={q.id} className="fb-author-q">
            <div className="fb-author-q-head">
              <strong>#{i + 1}</strong>
              <span className="fb-author-q-tools">
                <button className="ghost" disabled={i === 0} onClick={() => move(i, -1)} title="Move up">↑</button>
                <button className="ghost" disabled={i === questions.length - 1} onClick={() => move(i, 1)} title="Move down">↓</button>
              </span>
            </div>
            <textarea rows={2} placeholder="Question, e.g. How many Primogems does a 10-pull cost?" value={q.text} onChange={(e) => patch(i, { text: e.target.value })} />
            <div className="fb-author-q-row">
              <AnswerInput value={q.answer} onChange={(answer) => patch(i, { answer })} />
              <SourceField value={q.source} onChange={(source) => patch(i, { source })} />
            </div>
          </li>
        ))}
      </ol>
    </div>
  );
}

/** The optional Source stays out of the way behind "Add Source" until it has text. */
function SourceField({ value, onChange }: { value: string; onChange: (source: string) => void }) {
  const [adding, setAdding] = useState(false);
  if (!value && !adding)
    return (
      <button className="ghost fb-add-source" onClick={() => setAdding(true)}>
        Add Source
      </button>
    );
  return (
    <input
      placeholder="Source, shown at the reveal"
      value={value}
      autoFocus={adding && !value}
      onChange={(e) => onChange(e.target.value)}
      onBlur={() => !value.trim() && setAdding(false)}
    />
  );
}

function AnswerInput({ value, onChange }: { value: number | null; onChange: (n: number | null) => void }) {
  const [text, setText] = useState(value === null ? '' : String(value));
  const parsed = parseNumber(text);
  const invalid = text.trim() !== '' && parsed === null;
  return (
    <label className={`fb-author-answer ${invalid ? 'fb-invalid' : ''}`}>
      <input
        inputMode="numeric"
        placeholder="Answer"
        value={text}
        onChange={(e) => {
          setText(e.target.value);
          onChange(parseNumber(e.target.value));
        }}
      />
      <small>{invalid ? 'Whole number, 0 to 1 billion' : parsed !== null ? formatNumber(parsed) : 'Host enters at the reveal'}</small>
    </label>
  );
}
