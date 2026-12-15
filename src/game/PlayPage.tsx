// A Player's phone: enter a Guess, then place two Bet Markers (with Mora stacked on them).
import '@fontsource/cinzel/600.css';
import { useEffect, useState, type CSSProperties, type FormEvent } from 'react';
import { NameGate } from '../shared/NameGate';
import { getDeviceId, usePlayerName } from '../shared/player';
import {
  MARKERS_PER_PLAYER, ODDS, SMALLER_THAN_ALL, canBetOn, formatMora, formatNumber, join, parseNumber, ranking, setBets,
  submitGuess, type Bet, type FontaineGame, type Player,
} from './rules';
import { ART, MORA_ICON, useFontaineGame } from './useFontaine';
import './fontaine.css';

export function PlayPage() {
  const name = usePlayerName();
  const { game, storage, act } = useFontaineGame(700);
  const deviceId = getDeviceId();

  const me = game?.players.find((p) => p.deviceId === deviceId);
  useEffect(() => {
    if (game && name && me?.name !== name) act((g) => join(g, deviceId, name));
  }, [game, name, me?.name, deviceId, act]);

  if (!name)
    return (
      <NameGate className="fb-phone-gate">
        <img src={ART.emblem} alt="" width={90} />
        <h1 className="fb-phone-title">Fontaine Betting Battle</h1>
      </NameGate>
    );
  if (!game) return <div className="fb-loading">Opening the Opera Epiclese…</div>;
  if (!me)
    return (
      <div className="fb-phone fb-phone-center">
        <p>{game.players.length >= 7 ? 'This Battle is full.' : 'Joining…'}</p>
      </div>
    );

  return (
    <div className="fb-phone" style={{ '--player': me.color } as CSSProperties}>
      <header className="fb-phone-top">
        <span className="fb-phone-name">{me.name}</span>
        {game.questionNumber > 0 && game.step !== 'final' && <span className="fb-dim">Question {game.questionNumber}/7</span>}
        <span className="fb-phone-stash"><img src={MORA_ICON} alt="" />{formatMora(me.stash)}</span>
      </header>
      {storage === 'this-browser' && <p className="fb-error">Not connected to the server: this phone can’t reach the TV.</p>}
      <PhoneBody game={game} me={me} act={act} />
    </div>
  );
}

type Act = ReturnType<typeof useFontaineGame>['act'];

function PhoneBody({ game, me, act }: { game: FontaineGame; me: Player; act: Act }) {
  if (me.sittingOut) return <Waiting title="You’re in!" text="You join at the next Question." />;
  switch (game.step) {
    case 'lobby':
      return <Waiting title="You’re in!" text="Waiting for the Host to show the first Question." />;
    case 'guessing':
      return <GuessForm game={game} me={me} act={act} />;
    case 'betting':
      return <BetPanel game={game} me={me} act={act} />;
    case 'locked':
      return (
        <div className="fb-phone-body">
          <h2>Bets locked</h2>
          <MyBets game={game} me={me} />
          <p className="fb-dim">Watch the TV for the Answer.</p>
        </div>
      );
    case 'revealed': {
      const change = game.payouts[me.deviceId] ?? 0;
      return (
        <div className="fb-phone-body fb-phone-center">
          <p className="fb-dim">The Answer</p>
          <p className="fb-phone-answer">{formatNumber(game.answer ?? 0)}</p>
          <p className={`fb-phone-change ${change > 0 ? 'fb-up' : change < 0 ? 'fb-down' : ''}`}>
            {change > 0 ? `+${formatMora(change)}` : change < 0 ? formatMora(change) : 'No change'}
          </p>
        </div>
      );
    }
    case 'final': {
      const place = ranking(game.players).find((r) => r.player.deviceId === me.deviceId)?.place ?? 0;
      return <Waiting title={place === 1 ? 'You win!' : `Place ${place}`} text={`Final Stash: ${formatMora(me.stash)}`} />;
    }
  }
}

function Waiting({ title, text }: { title: string; text: string }) {
  return (
    <div className="fb-phone-body fb-phone-center">
      <img src={ART.emblem} alt="" width={110} />
      <h2>{title}</h2>
      <p className="fb-dim">{text}</p>
    </div>
  );
}

// ---------- Guess ----------

function GuessForm({ game, me, act }: { game: FontaineGame; me: Player; act: Act }) {
  const mine = game.guesses[me.deviceId];
  const [draft, setDraft] = useState('');
  const [editing, setEditing] = useState(mine === undefined);
  const [error, setError] = useState('');
  // A replaced or skipped Question clears every Guess: start over.
  useEffect(() => {
    if (mine === undefined) setEditing(true);
  }, [mine, game.current?.text]);

  const parsed = parseNumber(draft);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (parsed === null) return setError('A whole number from 0 to 1,000,000,000.');
    const refusal = await act((g) => submitGuess(g, me.deviceId, parsed));
    setError(refusal ?? '');
    if (!refusal) setEditing(false);
  };

  return (
    <div className="fb-phone-body">
      <p className="fb-phone-question">{game.current?.text}</p>
      {!editing && mine !== undefined ? (
        <div className="fb-phone-center">
          <p className="fb-dim">Your Guess</p>
          <p className="fb-phone-answer">{formatNumber(mine)}</p>
          <button className="ghost" onClick={() => { setDraft(String(mine)); setEditing(true); }}>Change</button>
        </div>
      ) : (
        <form className="fb-guess-form" onSubmit={submit}>
          <input
            inputMode="numeric"
            pattern="[0-9,]*"
            autoFocus
            placeholder="Your Guess"
            value={draft}
            onChange={(e) => setDraft(e.target.value.replace(/[^\d,]/g, ''))}
          />
          <p className="fb-dim fb-guess-preview">{parsed !== null ? formatNumber(parsed) : ' '}</p>
          {error && <p className="fb-error">{error}</p>}
          <button type="submit" disabled={parsed === null}>Submit Guess</button>
        </form>
      )}
    </div>
  );
}

// ---------- Bets ----------

function BetPanel({ game, me, act }: { game: FontaineGame; me: Player; act: Act }) {
  const bets = game.bets[me.deviceId] ?? [];
  const [error, setError] = useState('');
  const stacked = bets.reduce((s, b) => s + b.mora, 0);
  const free = Math.max(0, me.stash) - stacked;

  const save = async (next: Bet[]) => {
    navigator.vibrate?.(15);
    const refusal = await act((g) => setBets(g, me.deviceId, next));
    setError(refusal ?? '');
  };
  const place = (slot: number) => {
    if (bets.length >= MARKERS_PER_PLAYER) return setError('Both Bet Markers are placed. Pick one up first.');
    save([...bets, { slot, mora: 0 }]);
  };
  const byId = (id: string) => game.players.find((p) => p.deviceId === id)?.name ?? '?';

  return (
    <div className="fb-phone-body">
      <p className="fb-phone-hint">
        Tap a Slot to place a Bet Marker ({MARKERS_PER_PLAYER - bets.length} left). Free Mora: <strong>{formatMora(free)}</strong>
      </p>
      <ul className="fb-phone-slots">
        {game.slots.map((slot, i) =>
          !canBetOn(game.slots, i) ? null : (
            <li key={i}>
              <button className="fb-phone-slot" onClick={() => place(i)}>
                <span className="fb-phone-odds">{ODDS[i]}:1</span>
                <span className="fb-phone-slot-guess">
                  {i === SMALLER_THAN_ALL ? 'Smaller than all' : formatNumber(slot.guess!)}
                  <small>{slot.by.map(byId).join(', ')}</small>
                </span>
                <span className="fb-phone-mine">
                  {bets.filter((b) => b.slot === i).map((_, n) => <i key={n} className="fb-marker-dot" />)}
                </span>
              </button>
            </li>
          ),
        )}
      </ul>
      {bets.length > 0 && (
        <div className="fb-my-markers">
          {bets.map((b, n) => (
            <div key={n} className="fb-my-marker">
              <i className="fb-marker-dot" />
              <span>
                {b.slot === SMALLER_THAN_ALL ? 'Smaller than all' : formatNumber(game.slots[b.slot].guess!)} · {ODDS[b.slot]}:1
              </span>
              <span className="fb-stepper">
                <button className="ghost" disabled={b.mora === 0} onClick={() => save(bets.map((x, j) => (j === n ? { ...x, mora: x.mora - 1 } : x)))}>−</button>
                <b>{formatMora(b.mora)}</b>
                <button className="ghost" disabled={free <= 0} onClick={() => save(bets.map((x, j) => (j === n ? { ...x, mora: x.mora + 1 } : x)))}>+</button>
              </span>
              <button className="ghost fb-pick-up" onClick={() => save(bets.filter((_, j) => j !== n))}>Pick up</button>
            </div>
          ))}
        </div>
      )}
      {error && <p className="fb-error">{error}</p>}
    </div>
  );
}

function MyBets({ game, me }: { game: FontaineGame; me: Player }) {
  const bets = game.bets[me.deviceId] ?? [];
  if (bets.length === 0) return <p>No Bets this Question.</p>;
  return (
    <ul className="fb-my-bets">
      {bets.map((b, n) => (
        <li key={n}>
          <i className="fb-marker-dot" />
          {b.slot === SMALLER_THAN_ALL ? 'Smaller than all' : formatNumber(game.slots[b.slot].guess!)} at {ODDS[b.slot]}:1
          {b.mora > 0 && <> with {formatMora(b.mora)}</>}
        </li>
      ))}
    </ul>
  );
}
