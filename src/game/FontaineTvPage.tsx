// The laptop on the TV: the Question, the betting board, every Player's Stash, and the Host's buttons.
// Nothing moves on a timer: the Host moves the Battle on with the big button (or Space).
import '@fontsource/cinzel/600.css';
import { useEffect, useState, type CSSProperties } from 'react';
import {
  ODDS, QUESTIONS_PER_BATTLE, SMALLER_THAN_ALL, adjustStash, finish, formatMora, formatNumber, lockBets, newBattle,
  newFontaineGame, parseNumber, ranking, replaceQuestion, reveal, showGuesses, showQuestion, skipQuestion, undo,
  type FontaineGame, type Player,
} from './rules';
import type { AuthoredQuestion } from './questions';
import { ART, MORA_ICON, useFontaineGame, useQuestionSet } from './useFontaine';
import './fontaine.css';

export function FontaineTvPage() {
  const { game, storage, act } = useFontaineGame(500);
  const { questionSet } = useQuestionSet(5000);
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
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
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

      {game.step === 'lobby' && <Lobby game={game} />}
      {game.step === 'final' && <FinalResults game={game} />}
      {game.step !== 'lobby' && game.step !== 'final' && game.current && (
        <main className="fb-stage">
          <section className="fb-question">
            <span className="fb-question-number">Question {game.questionNumber} of {QUESTIONS_PER_BATTLE}</span>
            <h1>{game.current.text}</h1>
            {game.step === 'revealed' && game.answer !== null && (
              <div className="fb-answer">
                Answer <strong>{formatNumber(game.answer)}</strong>
                {game.current.source && <span className="fb-source">{game.current.source}</span>}
              </div>
            )}
          </section>
          {game.step === 'guessing' ? <GuessStatus game={game} /> : <Board game={game} />}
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
        <StashBar game={game} run={run} />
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

// ---------- Host bar ----------

function HostBar({ game, run, storage }: { game: FontaineGame; run: (r: (g: FontaineGame) => FontaineGame | string) => void; storage: string | null }) {
  const confirmNewGame = () => {
    if (window.confirm('Start a new game? Everyone leaves and has to rejoin. Played Questions stay Played.'))
      run((g) => newFontaineGame(g.played));
  };
  return (
    <header className="fb-hostbar">
      <span className="fb-title">Fontaine Betting Battle</span>
      {storage === 'this-browser' && <span className="fb-error">Server store not set up: phones can’t connect</span>}
      <span className="fb-join">Join at <strong>{location.host}/play</strong></span>
      <nav>
        <button className="ghost" disabled={!game.before} onClick={() => run(undo)}>Undo</button>
        <button className="ghost" onClick={() => document.documentElement.requestFullscreen?.()}>Fullscreen</button>
        <button className="ghost" onClick={confirmNewGame}>New Game</button>
      </nav>
    </header>
  );
}

// ---------- Lobby ----------

function Lobby({ game }: { game: FontaineGame }) {
  return (
    <main className="fb-lobby">
      <img className="fb-lobby-art" src={ART.neuvillette} alt="" />
      <div className="fb-lobby-text">
        <img src={ART.emblem} alt="" className="fb-emblem" />
        <h1>Fontaine Betting Battle</h1>
        <p>Guess the number. Bet on the closest Guess without going over.</p>
        <p className="fb-lobby-join">Phones: <strong>{location.host}/play</strong></p>
        <ul className="fb-lobby-players">
          {game.players.map((p) => (
            <li key={p.deviceId} style={{ '--player': p.color } as CSSProperties}>{p.name}</li>
          ))}
          {game.players.length === 0 && <li className="fb-dim">Waiting for Players…</li>}
        </ul>
      </div>
    </main>
  );
}

// ---------- Guessing ----------

function GuessStatus({ game }: { game: FontaineGame }) {
  return (
    <section className="fb-guess-status">
      <p>Enter your Guess on your phone</p>
      <ul>
        {game.players.filter((p) => !p.sittingOut).map((p) => (
          <li key={p.deviceId} className={p.deviceId in game.guesses ? 'fb-done' : ''} style={{ '--player': p.color } as CSSProperties}>
            {p.name} {p.deviceId in game.guesses ? '✓' : '…'}
          </li>
        ))}
      </ul>
    </section>
  );
}

// ---------- The board ----------

function Board({ game }: { game: FontaineGame }) {
  const byId = (id: string) => game.players.find((p) => p.deviceId === id);
  const revealed = game.step === 'revealed';
  return (
    <section className="fb-board">
      {game.slots.map((slot, i) => {
        const open = i === SMALLER_THAN_ALL || slot.guess !== null;
        const bets = game.players.flatMap((p) =>
          (game.bets[p.deviceId] ?? []).map((b, n) => ({ player: p, mora: b.mora, key: `${p.deviceId}-${n}`, slot: b.slot })),
        ).filter((b) => b.slot === i);
        const won = revealed && game.winningSlot === i;
        return (
          <div key={i} className={`fb-slot ${open ? '' : 'fb-slot-empty'} ${won ? 'fb-won' : ''} ${revealed && !won ? 'fb-lost' : ''} ${i === SMALLER_THAN_ALL ? 'fb-smaller' : ''}`}>
            <div className="fb-odds">{ODDS[i]} : 1</div>
            <div className="fb-slot-guess" style={{ '--len': slot.guess !== null ? Math.max(6, formatNumber(slot.guess).length) : 6 } as CSSProperties}>
              {i === SMALLER_THAN_ALL ? <span className="fb-smaller-label">Smaller than all</span> : slot.guess !== null ? formatNumber(slot.guess) : ''}
            </div>
            <div className="fb-guessers">
              {slot.by.map((id) => {
                const p = byId(id);
                return p && <span key={id} style={{ '--player': p.color } as CSSProperties}>{p.name}</span>;
              })}
            </div>
            <div className="fb-bets">
              {bets.map((b) => (
                <span key={b.key} className="fb-marker" style={{ '--player': b.player.color } as CSSProperties} title={b.player.name}>
                  <i>{b.player.name.slice(0, 1).toUpperCase()}</i>
                  {b.mora > 0 && <b>{formatMora(b.mora)}</b>}
                </span>
              ))}
            </div>
          </div>
        );
      })}
    </section>
  );
}

// ---------- Stashes ----------

function StashBar({ game, run }: { game: FontaineGame; run: (r: (g: FontaineGame) => FontaineGame | string) => void }) {
  return (
    <div className="fb-stashes">
      {game.players.map((p) => (
        <StashCard key={p.deviceId} game={game} player={p} run={run} />
      ))}
    </div>
  );
}

function StashCard({ game, player, run }: { game: FontaineGame; player: Player; run: (r: (g: FontaineGame) => FontaineGame | string) => void }) {
  const change = game.step === 'revealed' ? game.payouts[player.deviceId] : undefined;
  const status =
    player.sittingOut ? 'Next Question'
    : game.step === 'guessing' ? (player.deviceId in game.guesses ? 'Guessed' : 'Guessing…')
    : game.step === 'betting' ? `${(game.bets[player.deviceId] ?? []).length}/2 Bets`
    : '';
  return (
    <div className="fb-stash" style={{ '--player': player.color } as CSSProperties}>
      <span className="fb-stash-name">{player.name}</span>
      <span className="fb-stash-mora">
        <img src={MORA_ICON} alt="" />
        {formatMora(player.stash)}
      </span>
      {change !== undefined && change !== 0 && (
        <span className={`fb-change ${change > 0 ? 'fb-up' : 'fb-down'}`}>{change > 0 ? '+' : ''}{formatMora(change)}</span>
      )}
      {status && <span className="fb-stash-status">{status}</span>}
      <span className="fb-adjust">
        <button className="ghost" onClick={() => run((g) => adjustStash(g, player.deviceId, -1))}>−</button>
        <button className="ghost" onClick={() => run((g) => adjustStash(g, player.deviceId, 1))}>+</button>
      </span>
    </div>
  );
}

// ---------- Final Results ----------

function FinalResults({ game }: { game: FontaineGame }) {
  const ranked = ranking(game.players);
  const podium = [2, 1, 3].map((place) => ranked.filter((r) => r.place === place));
  return (
    <main className="fb-final">
      <img className="fb-final-art" src={ART.furina} alt="" />
      <div className="fb-final-body">
        <h1>The verdict</h1>
        <div className="fb-podium">
          {podium.map((group, i) =>
            group.length === 0 ? <div key={i} /> : (
              <div key={i} className={`fb-step fb-place-${group[0].place}`}>
                {group.map(({ player }) => (
                  <div key={player.deviceId} className="fb-podium-name" style={{ '--player': player.color } as CSSProperties}>
                    {player.name}
                    <span><img src={MORA_ICON} alt="" />{formatMora(player.stash)}</span>
                  </div>
                ))}
                <div className="fb-block">{group[0].place}</div>
              </div>
            ),
          )}
        </div>
        {ranked.filter((r) => r.place > 3).length > 0 && (
          <ol className="fb-rest">
            {ranked.filter((r) => r.place > 3).map(({ player, place }) => (
              <li key={player.deviceId} value={place}>{player.name}: {formatMora(player.stash)}</li>
            ))}
          </ol>
        )}
      </div>
    </main>
  );
}
