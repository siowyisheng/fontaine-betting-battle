// The Host's own PC (or a TV, when playing in one room): the board, every Stash, and the Host's buttons.
// Nothing moves on a timer: the Host moves the Battle on with the big button (or Space).
import { useEffect, useState, type CSSProperties } from 'react';
import { Link } from 'react-router';
import { getDeviceId } from '../shared/player';
import { Board, FinalResults, GuessStatus, Lobby, QuestionHeader, StashBar, type Run } from './Board';
import { HostGate } from './HostGate';
import type { AuthoredQuestion } from './questions';
import {
  QUESTIONS_PER_BATTLE, finish, lockBets, newBattle, newFontaineGame, parseNumber, replaceQuestion, reveal, showGuesses,
  showQuestion, skipQuestion, undo, type FontaineGame,
} from './rules';
import { ART, useBonks, useFontaineGame, useQuestionSet } from './useFontaine';
import './fontaine.css';

export function HostPage() {
  return (
    <HostGate title="Fontaine Betting Battle: Host">
      <HostBoard />
    </HostGate>
  );
}

const joinLink = () => location.host;

function HostBoard() {
  const { game, storage, act } = useFontaineGame(500);
  const { questionSet } = useQuestionSet(5000);
  const bonks = useBonks(game, getDeviceId());
  const questions = questionSet?.questions ?? [];
  const [typedAnswer, setTypedAnswer] = useState('');
  const [error, setError] = useState('');

  const run = async (rule: (g: FontaineGame) => FontaineGame | string) => {
    const refusal = await act(rule);
    setError(refusal ?? '');
    return refusal;
  };

  const primary = game ? primaryAction(game, questions, typedAnswer) : null;
  useEffect(() => setTypedAnswer(''), [game?.questionNumber, game?.current?.text]);

  // Space = the big button.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLButtonElement) return;
      if ((e.target as HTMLElement | null)?.getAttribute?.('role') === 'button') return;
      if (e.key === ' ' && primary) {
        e.preventDefault();
        run(primary.rule);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  if (!game) return <div className="fb-loading">Opening the Opera Epiclese…</div>;

  const needsTypedAnswer = game.step === 'locked' && game.current?.answer === null;

  return (
    <div className="fb-tv" style={{ '--opera': `url(${ART.opera})` } as CSSProperties}>
      <HostBar game={game} run={run} storage={storage} />

      {game.step === 'lobby' && (
        <Lobby game={game}>
          <p className="fb-lobby-join">Players join at <strong>{joinLink()}</strong></p>
        </Lobby>
      )}
      {game.step === 'final' && <FinalResults game={game} />}
      {game.step !== 'lobby' && game.step !== 'final' && game.current && (
        <main className="fb-stage">
          <QuestionHeader game={game} />
          {game.step === 'guessing' ? <GuessStatus game={game} bonks={bonks} /> : <Board game={game} />}
        </main>
      )}

      <footer className="fb-bottom">
        <div className="fb-actions">
          {needsTypedAnswer && (
            <input
              className="fb-typed-answer"
              inputMode="numeric"
              placeholder="Type the Answer"
              value={typedAnswer}
              onChange={(e) => setTypedAnswer(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && primary && run(primary.rule)}
            />
          )}
          {primary && (
            <button className="fb-primary" onClick={() => run(primary.rule)}>
              {primary.label}
            </button>
          )}
          {game.step === 'guessing' && (
            <>
              <button className="ghost" onClick={() => run((g) => skipQuestion(g, questions))}>Skip Question</button>
              <button
                className="ghost"
                onClick={() => {
                  const text = window.prompt('Type the Question to play instead. You’ll enter its Answer at the reveal.');
                  if (text?.trim()) run((g) => replaceQuestion(g, text));
                }}
              >
                Replace Question
              </button>
            </>
          )}
          {error && <span className="fb-error">{error}</span>}
        </div>
        <StashBar game={game} bonks={bonks} run={run as Run} />
      </footer>
    </div>
  );
}

function primaryAction(game: FontaineGame, questions: AuthoredQuestion[], typed: string) {
  switch (game.step) {
    case 'lobby':
      return { label: 'Show Question', rule: (g: FontaineGame) => showQuestion(g, questions) };
    case 'guessing': {
      const n = Object.keys(game.guesses).length;
      const of = game.players.filter((p) => !p.sittingOut).length;
      return { label: `Show Guesses (${n}/${of})`, rule: showGuesses };
    }
    case 'betting':
      return { label: 'Lock Bets', rule: lockBets };
    case 'locked':
      return { label: 'Reveal Answer', rule: (g: FontaineGame) => reveal(g, parseNumber(typed)) };
    case 'revealed':
      return game.questionNumber < QUESTIONS_PER_BATTLE
        ? { label: 'Next Question', rule: (g: FontaineGame) => showQuestion(g, questions) }
        : { label: 'Final Results', rule: finish };
    case 'final':
      return { label: 'New Battle', rule: newBattle };
  }
}

function HostBar({ game, run, storage }: { game: FontaineGame; run: Run; storage: string | null }) {
  const confirmNewGame = () => {
    if (window.confirm('Start a new game? Everyone leaves and has to rejoin. Played Questions stay Played.'))
      run((g) => newFontaineGame(g.played));
  };
  return (
    <header className="fb-hostbar">
      <span className="fb-title">Fontaine Betting Battle</span>
      {storage === 'this-browser' && <span className="fb-error">Server store not set up: Players can’t connect</span>}
      <span className="fb-join">Players join at <strong>{joinLink()}</strong></span>
      <nav>
        <Link to="/author" className="fb-home">Questions</Link>
        <button className="ghost" disabled={!game.before} onClick={() => run(undo)}>Undo</button>
        <button className="ghost" onClick={() => document.documentElement.requestFullscreen?.()}>Fullscreen</button>
        <button className="ghost" onClick={confirmNewGame}>New Game</button>
      </nav>
    </header>
  );
}
