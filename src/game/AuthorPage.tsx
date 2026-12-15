// The Host writes the Questions and Answers here. Behind a passcode, since it shows every Answer.
import '@fontsource/cinzel/600.css';
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import { HostGate } from './HostGate';
import { blankQuestion, type AuthoredQuestion, type QuestionSet } from './questions';
import { formatNumber, markAllUnplayed, onTvNow, parseNumber, setPlayed, type FontaineGame } from './rules';
import { useFontaineGame, useQuestionSet } from './useFontaine';
import './fontaine.css';

export function AuthorPage() {
  return (
    <HostGate title="Fontaine Betting Battle: Questions">
      <AuthorEditor />
    </HostGate>
  );
}

function AuthorEditor() {
  const { questionSet, update } = useQuestionSet(60_000);
  const { game, act } = useFontaineGame(10_000);
  if (!questionSet) return <div className="fb-loading">Loading the Questions…</div>;
  return (
    <Editor
      initial={questionSet}
      played={game?.played ?? []}
      onTv={game ? onTvNow(game) : null}
      markPlayed={(rule) => act(rule)}
      save={(next) => update((d) => ({ ...next, passcodeHash: d?.passcodeHash ?? next.passcodeHash }))}
    />
  );
}

type SaveState = 'saved' | 'saving' | 'unsaved' | 'error';

interface EditorProps {
  initial: QuestionSet;
  played: string[];
  onTv: string | null;
  markPlayed: (rule: (g: FontaineGame) => FontaineGame | string) => Promise<string | null>;
  save: (next: QuestionSet) => Promise<string | null>;
}

function Editor({ initial, played, onTv, markPlayed, save }: EditorProps) {
  const [markError, setMarkError] = useState('');
  const mark = async (rule: (g: FontaineGame) => FontaineGame | string) => {
    const refusal = await markPlayed(rule);
    setMarkError(refusal && refusal !== 'No change.' ? refusal : '');
  };
  const [draft, setDraft] = useState(initial);
  const [saveState, setSaveState] = useState<SaveState>('saved');
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const change = (next: QuestionSet) => {
    setDraft(next);
    setSaveState('unsaved');
    clearTimeout(timer.current);
    timer.current = setTimeout(async () => {
      setSaveState('saving');
      setSaveState((await save(next)) ? 'error' : 'saved');
    }, 700);
  };
  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => saveState !== 'saved' && e.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [saveState]);

  const questions = draft.questions;
  const setQuestions = (qs: AuthoredQuestion[]) => change({ ...draft, questions: qs });
  const patch = (i: number, p: Partial<AuthoredQuestion>) => setQuestions(questions.map((q, j) => (j === i ? { ...q, ...p } : q)));
  const move = (i: number, by: number) => {
    const qs = [...questions];
    const [q] = qs.splice(i, 1);
    qs.splice(i + by, 0, q);
    setQuestions(qs);
  };
  const remove = (i: number) => {
    if (window.confirm('Delete this Question?')) setQuestions(questions.filter((_, j) => j !== i));
  };

  const ready = questions.filter((q) => q.text.trim());
  const unplayed = ready.filter((q) => !played.includes(q.id)).length;

  return (
    <div className="fb-author">
      <header className="fb-author-top">
        <Link to="/host" className="fb-home">← Host page</Link>
        <h1>Fontaine Betting Battle: Questions</h1>
        <span className={`fb-save fb-save-${saveState}`}>
          {{ saved: 'All changes saved', saving: 'Saving…', unsaved: 'Unsaved changes', error: 'Couldn’t save. Try again.' }[saveState]}
        </span>
      </header>
      <p className="fb-dim">
        {ready.length} Questions ready, {unplayed} unplayed. Each Battle plays the next 7 unplayed Questions, top to bottom.
        Answers are whole numbers from 0 to 1 billion; leave one empty to enter it at the reveal.
      </p>
      <p className="fb-author-mark-all">
        <button
          className="ghost"
          disabled={played.every((id) => id === onTv)}
          onClick={() => window.confirm('Mark every Question unplayed? (The one in play now stays Played.)') && mark(markAllUnplayed)}
        >
          Mark all unplayed
        </button>
        {markError && <span className="fb-error">{markError}</span>}
      </p>

      <ol className="fb-author-list">
        {questions.map((q, i) => {
          const isPlayed = played.includes(q.id);
          return (
            <li key={q.id} className={`fb-author-q ${isPlayed ? 'fb-played' : ''}`}>
              <div className="fb-author-q-head">
                <strong>#{i + 1}</strong>
                {isPlayed && <span className="fb-played-tag">Played</span>}
                {onTv === q.id ? (
                  <span className="fb-on-tv">In play now</span>
                ) : (
                  <button className="ghost fb-mark" onClick={() => mark((g) => setPlayed(g, q.id, !isPlayed))}>
                    {isPlayed ? 'Mark unplayed' : 'Mark played'}
                  </button>
                )}
                <span className="fb-author-q-tools">
                  <button className="ghost" disabled={i === 0} onClick={() => move(i, -1)} title="Move up">↑</button>
                  <button className="ghost" disabled={i === questions.length - 1} onClick={() => move(i, 1)} title="Move down">↓</button>
                  <button className="ghost" onClick={() => remove(i)}>Delete</button>
                </span>
              </div>
              <textarea rows={2} placeholder="Question, e.g. How many Primogems does a 10-pull cost?" value={q.text} onChange={(e) => patch(i, { text: e.target.value })} />
              <div className="fb-author-q-row">
                <AnswerInput value={q.answer} onChange={(answer) => patch(i, { answer })} />
                <input placeholder="Source note (optional), shown at the reveal" value={q.source} onChange={(e) => patch(i, { source: e.target.value })} />
              </div>
            </li>
          );
        })}
      </ol>
      <button onClick={() => setQuestions([...questions, blankQuestion()])}>Add Question</button>
    </div>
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
