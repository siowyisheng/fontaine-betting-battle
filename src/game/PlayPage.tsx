// A Player's own PC or phone: enter a Guess, then place two Bet Markers (with Mora stacked on them).
// On a PC the full board sits beside your controls; on a phone the same things are stacked in a column.
import '@fontsource/cinzel/600.css';
import { useEffect, useRef, useState, type CSSProperties, type FormEvent } from 'react';
import { NameGate } from '../shared/NameGate';
import { getDeviceId, setPlayerName, usePlayerName } from '../shared/player';
import { CONNECTION_ERROR } from '../shared/sharedDoc';
import { Board, FinalResults, GuessStatus, Lobby, QuestionHeader, StashBar, bonkable, playerStatus, type BoardBetting } from './Board';
import {
  MARKERS_PER_PLAYER, MAX_PLAYERS, ODDS, QUESTIONS_PER_BATTLE, SMALLER_THAN_ALL, canBetOn, formatMora, formatNumber, join,
  leave, parseNumber, ranking, renamePlayer, setBets, submitGuess, type Bet, type FontaineGame, type Player,
} from './rules';
import { ART, MORA_ICON, useBonks, useFontaineGame, type Bonks } from './useFontaine';
import './fontaine.css';

type Act = ReturnType<typeof useFontaineGame>['act'];
const color = (p: Player) => ({ '--player': p.color }) as CSSProperties;

export function PlayPage() {
  const name = usePlayerName();
  const { game, storage, act } = useFontaineGame(700);
  const deviceId = getDeviceId();
  const bonks = useBonks(game, deviceId);

  const me = game?.players.find((p) => p.deviceId === deviceId);
  const removed = !!game?.removed?.includes(deviceId);
  const full = !!game && game.players.length >= MAX_PLAYERS;
  useEffect(() => {
    if (game && name && !me && !removed && !full) act((g) => join(g, deviceId, name));
  }, [game, name, me, removed, full, deviceId, act]);

  if (!name)
    return (
      <NameGate className="fb-phone-gate">
        <img src={ART.emblem} alt="" width={90} />
        <h1 className="fb-phone-title">Fontaine Betting Battle</h1>
      </NameGate>
    );
  if (!game) return <div className="fb-loading">Opening the Opera Epiclese…</div>;
  if (removed && !me)
    return (
      <div className="fb-phone fb-phone-center">
        <img src={ART.emblem} alt="" width={90} />
        <h2 className="fb-phone-title">The Host removed you</h2>
        <p className="fb-dim">If that was a mistake, join again. You’ll start with an empty Stash.</p>
        <button disabled={full} onClick={() => act((g) => join(g, deviceId, name))}>{full ? 'The Battle is full' : 'Join again'}</button>
      </div>
    );
  if (!me)
    return (
      <div className="fb-phone fb-phone-center">
        <p>{full ? 'This Battle is full.' : 'Joining…'}</p>
      </div>
    );

  return <PlayerScreen game={game} me={me} act={act} bonks={bonks} storage={storage} />;
}

function PlayerScreen({ game, me, act, bonks, storage }: { game: FontaineGame; me: Player; act: Act; bonks: Bonks; storage: string | null }) {
  const draft = useBetDraft(game, me, act);
  const betting: BoardBetting | undefined =
    game.step === 'betting' && !me.sittingOut
      ? { deviceId: me.deviceId, bets: draft.bets, canPlace: draft.bets.length < MARKERS_PER_PLAYER, place: draft.place, pickUp: draft.pickUp }
      : undefined;
  return (
    <div className="fb-phone fb-player" style={{ ...color(me), '--opera': `url(${ART.opera})` } as CSSProperties}>
      <header className="fb-phone-top">
        <span className="fb-phone-name">{me.name}</span>
        {game.questionNumber > 0 && game.step !== 'final' && <span className="fb-dim">Question {game.questionNumber}/{QUESTIONS_PER_BATTLE}</span>}
        <span className="fb-phone-stash"><img src={MORA_ICON} alt="" />{formatMora(me.stash)}</span>
      </header>
      {storage === 'this-browser' && <p className="fb-error fb-banner">Not connected to the server: you’re playing on your own.</p>}
      <div className="fb-player-main">
        <section className="fb-player-board fb-wide-only">
          <WideBoard game={game} bonks={bonks} me={me} betting={betting} />
        </section>
        <aside className="fb-player-panel">
          <Panel game={game} me={me} act={act} bonks={bonks} draft={draft} />
        </aside>
      </div>
    </div>
  );
}

/** The board as the Host sees it, for a PC. */
function WideBoard({ game, bonks, me, betting }: { game: FontaineGame; bonks: Bonks; me: Player; betting?: BoardBetting }) {
  return (
    <>
      {game.step === 'lobby' && <Lobby game={game} />}
      {game.step === 'final' && <FinalResults game={game} />}
      {game.step !== 'lobby' && game.step !== 'final' && game.current && (
        <main className="fb-stage">
          <QuestionHeader game={game} />
          {game.step === 'guessing' ? <GuessStatus game={game} bonks={bonks} viewerId={me.deviceId} /> : <Board game={game} betting={betting} />}
        </main>
      )}
      <StashBar game={game} bonks={bonks} viewerId={me.deviceId} />
    </>
  );
}

function Panel({ game, me, act, bonks, draft }: { game: FontaineGame; me: Player; act: Act; bonks: Bonks; draft: BetDraft }) {
  const shaking = bonks.shaking.has(me.deviceId);
  if (game.step === 'lobby') return <LobbyPanel game={game} me={me} act={act} />;
  if (game.step === 'final') {
    const place = ranking(game.players).find((r) => r.player.deviceId === me.deviceId)?.place ?? 0;
    return (
      <div className="fb-phone-body">
        <Waiting title={place === 1 ? 'You win!' : `Place ${place}`} text={`Your Score: ${formatMora(me.stash)}`} />
        <PlayerList game={game} me={me} bonks={bonks} />
      </div>
    );
  }
  return (
    <div className="fb-phone-body">
      <p className="fb-phone-question fb-narrow-only">{game.current?.text}</p>
      {me.sittingOut ? (
        <Waiting title="You’re in!" text="You join at the next Question." />
      ) : game.step === 'guessing' ? (
        <GuessForm key={`${game.questionNumber}-${game.current?.text}`} game={game} me={me} act={act} shaking={shaking} />
      ) : game.step === 'betting' || game.step === 'locked' ? (
        <BetPanel game={game} me={me} draft={draft} shaking={shaking} />
      ) : (
        <Revealed game={game} me={me} />
      )}
      {game.step !== 'betting' && game.step !== 'guessing' && <SlotList game={game} />}
      {game.step === 'guessing' && <GuessingList game={game} me={me} bonks={bonks} />}
      <PlayerList game={game} me={me} bonks={bonks} />
    </div>
  );
}

function Waiting({ title, text }: { title: string; text: string }) {
  return (
    <div className="fb-phone-center fb-waiting">
      <img src={ART.emblem} alt="" width={110} />
      <h2>{title}</h2>
      <p className="fb-dim">{text}</p>
    </div>
  );
}

// ---------- Lobby ----------

function LobbyPanel({ game, me, act }: { game: FontaineGame; me: Player; act: Act }) {
  const [error, setError] = useState('');
  const rename = async () => {
    const next = window.prompt('Your name:', me.name)?.trim();
    if (!next || next === me.name) return;
    const refusal = await act((g) => renamePlayer(g, me.deviceId, next));
    if (refusal) return setError(refusal);
    setPlayerName(next);
    setError('');
  };
  const leaveBattle = async () => {
    if (!window.confirm('Leave this Battle? You can join again with any name.')) return;
    const refusal = await act((g) => leave(g, me.deviceId));
    if (refusal) return setError(refusal);
    setPlayerName('');
  };
  return (
    <div className="fb-phone-body">
      <Waiting title="You’re in!" text="Waiting for the Host to show the first Question." />
      <div className="fb-lobby-actions">
        <button className="ghost" onClick={rename}>Change name</button>
        <button className="ghost" onClick={leaveBattle}>Leave</button>
      </div>
      {error && <p className="fb-error">{error}</p>}
      <ul className="fb-lobby-players fb-narrow-only">
        {game.players.map((p) => (
          <li key={p.deviceId} style={color(p)}>{p.name}{p.deviceId === me.deviceId ? ' (you)' : ''}</li>
        ))}
      </ul>
    </div>
  );
}

// ---------- Guess ----------

function GuessForm({ game, me, act, shaking }: { game: FontaineGame; me: Player; act: Act; shaking: boolean }) {
  const mine = game.guesses[me.deviceId];
  const [draft, setDraft] = useState('');
  const [editing, setEditing] = useState(mine === undefined);
  const [error, setError] = useState('');
  useEffect(() => {
    if (mine === undefined) setEditing(true);
  }, [mine]);

  const parsed = parseNumber(draft);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (parsed === null) return setError('A whole number from 0 to 1,000,000,000.');
    const refusal = await act((g) => submitGuess(g, me.deviceId, parsed));
    setError(refusal ?? '');
    if (!refusal) setEditing(false);
  };

  if (!editing && mine !== undefined)
    return (
      <div className="fb-phone-center fb-my-guess">
        <p className="fb-dim">Your Guess</p>
        <p className="fb-phone-answer">{formatNumber(mine)}</p>
        <button className="ghost" onClick={() => { setDraft(String(mine)); setEditing(true); }}>Change</button>
      </div>
    );
  return (
    <form className={`fb-guess-form${shaking ? ' fb-shake' : ''}`} onSubmit={submit}>
      {shaking && <p className="fb-bonked">Bonk! Everyone’s waiting for your Guess.</p>}
      <input
        inputMode="numeric"
        pattern="[0-9,]*"
        autoFocus
        placeholder="Your Guess"
        aria-label="Your Guess"
        value={draft}
        onChange={(e) => setDraft(e.target.value.replace(/[^\d,]/g, ''))}
      />
      <p className="fb-dim fb-guess-preview">{parsed !== null ? formatNumber(parsed) : ' '}</p>
      {error && <p className="fb-error">{error}</p>}
      <button type="submit" disabled={parsed === null}>Submit Guess</button>
    </form>
  );
}

/** Phones: who is still guessing, to Bonk. (On a PC the board shows this.) */
function GuessingList({ game, me, bonks }: { game: FontaineGame; me: Player; bonks: Bonks }) {
  const others = game.players.filter((p) => !p.sittingOut);
  return (
    <section className="fb-narrow-only fb-guessing-list">
      <ul>
        {others.map((p) => {
          const done = p.deviceId in game.guesses;
          return (
            <li key={p.deviceId} style={color(p)} {...bonkable(bonks, p.deviceId, done ? 'fb-done' : '')}>
              {p.name}{p.deviceId === me.deviceId ? ' (you)' : ''} {done ? '✓' : '…'}
            </li>
          );
        })}
      </ul>
      {others.some((p) => bonks.canBonk(p.deviceId)) && <p className="fb-bonk-hint">Tap someone still guessing to Bonk them.</p>}
    </section>
  );
}

// ---------- Bets ----------

type SaveStatus = 'saved' | 'saving' | 'failed';
const LATE = 'Bets were locked before your last change. These are the Bets that count.';
const SOON_MS = 400;

/**
 * Your Bets change on your screen at once and are sent shortly after you stop changing them
 * (when you let go of a slider, or just after your last tap). Every save sends your newest Bets,
 * so quick taps are never lost, and a failed save stays on screen until you retry it.
 * Shared by the side panel and the board, so both show the same Bets.
 */
function useBetDraft(game: FontaineGame, me: Player, act: Act) {
  const serverBets = game.bets[me.deviceId] ?? [];
  const locked = game.step === 'locked';
  const [draft, setDraft] = useState<Bet[] | null>(null);
  const draftRef = useRef<Bet[] | null>(null);
  const [status, setStatus] = useState<SaveStatus>('saved');
  const [note, setNote] = useState('');
  const inFlight = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const bets = locked ? serverBets : (draft ?? serverBets);
  const stacked = bets.reduce((s, b) => s + b.mora, 0);
  const free = Math.max(0, Math.max(0, me.stash) - stacked);

  const flush = async () => {
    clearTimeout(timer.current);
    const next = draftRef.current;
    if (!next || inFlight.current) return;
    inFlight.current = true;
    setStatus('saving');
    const refusal = await act((g) => setBets(g, me.deviceId, next));
    inFlight.current = false;
    if (refusal === 'Bets are closed.') {
      draftRef.current = null;
      setDraft(null);
      setStatus('saved');
      setNote(LATE);
      return;
    }
    if (refusal) {
      setStatus('failed');
      setNote(refusal === CONNECTION_ERROR ? 'Couldn’t reach the game.' : refusal);
      return;
    }
    if (draftRef.current !== next) return void flush(); // changed again while saving: send the newest
    draftRef.current = null;
    setDraft(null);
    setStatus('saved');
  };

  /** `soon`: send shortly after the last change; `held`: a slider still being dragged (sent when let go). */
  const change = (next: Bet[], when: 'soon' | 'held' = 'soon') => {
    if (game.step !== 'betting') return;
    draftRef.current = next;
    setDraft(next);
    setNote('');
    setStatus('saving');
    clearTimeout(timer.current);
    timer.current = setTimeout(flush, when === 'held' ? 1500 : SOON_MS);
  };

  // Locked with a change that never reached the game: say so, and show what counts.
  useEffect(() => {
    if (locked && draftRef.current) {
      clearTimeout(timer.current);
      draftRef.current = null;
      setDraft(null);
      setStatus('saved');
      setNote(LATE);
    }
  }, [locked]);
  // A new Question starts with no Bets and no notes.
  useEffect(() => {
    clearTimeout(timer.current);
    draftRef.current = null;
    setDraft(null);
    setStatus('saved');
    setNote('');
  }, [game.questionNumber]);
  useEffect(() => () => clearTimeout(timer.current), []);

  const place = (slot: number) => {
    if (bets.length >= MARKERS_PER_PLAYER) return setNote('Both Bet Markers are placed. Pick one up first.');
    change([...bets, { slot, mora: 0 }]);
  };
  const pickUp = (n: number) => change(bets.filter((_, j) => j !== n));
  const setMora = (n: number, mora: number, when: 'soon' | 'held' = 'soon') => {
    const max = bets[n].mora + free;
    const clamped = Math.max(0, Math.min(max, Math.round(mora)));
    if (clamped !== bets[n].mora) change(bets.map((b, j) => (j === n ? { ...b, mora: clamped } : b)), when);
  };

  return { bets, free, locked, status, note, flush, place, pickUp, setMora };
}

type BetDraft = ReturnType<typeof useBetDraft>;

function BetPanel({ game, me, draft, shaking }: { game: FontaineGame; me: Player; draft: BetDraft; shaking: boolean }) {
  const { bets, free, locked, status, note, flush, place, pickUp, setMora } = draft;
  const statusLabel =
    status === 'saving' ? <span className="fb-save-state">Saving…</span>
    : status === 'failed' ? <button className="fb-retry" onClick={flush}>Not saved – tap to retry</button>
    : null;

  if (locked)
    return (
      <div className="fb-bet-panel">
        <h2>Bets locked</h2>
        {note && <p className="fb-error">{note}</p>}
        <MyBets game={game} me={me} />
        <p className="fb-dim">Waiting for the Host to reveal the Answer.</p>
      </div>
    );

  return (
    <div className={`fb-bet-panel${shaking ? ' fb-shake' : ''}`}>
      {shaking && <p className="fb-bonked">Bonk! Everyone’s waiting for your Bets.</p>}
      <p className="fb-phone-hint">
        Tap a Slot<span className="fb-wide-inline"> here or on the board</span> to place a Bet Marker ({MARKERS_PER_PLAYER - bets.length} left). Free Mora: <strong>{formatMora(free)}</strong>
      </p>
      <ul className="fb-phone-slots">
        {game.slots.map((_, i) =>
          !canBetOn(game.slots, i) ? null : (
            <li key={i}>
              <button className="fb-phone-slot" onClick={() => place(i)}>
                <SlotRow game={game} index={i} mine={bets} me={me} />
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
              <span>{slotLabel(game, b.slot)} · {ODDS[b.slot]}:1</span>
              <button className="ghost fb-pick-up" onClick={() => pickUp(n)}>Pick up</button>
              <div className="fb-mora-control">
                <input
                  type="range"
                  min={0}
                  max={b.mora + free}
                  step={1}
                  value={b.mora}
                  disabled={b.mora + free === 0}
                  aria-label="Mora on this Bet"
                  onChange={(e) => setMora(n, Number(e.target.value), 'held')}
                  onPointerUp={flush}
                  onKeyUp={flush}
                  onBlur={flush}
                />
                <span className="fb-stepper">
                  <button className="ghost" aria-label="1M less" disabled={b.mora === 0} onClick={() => setMora(n, b.mora - 1)}>−</button>
                  <MoraBox value={b.mora} max={b.mora + free} onChange={(m) => setMora(n, m)} />
                  <button className="ghost" aria-label="1M more" disabled={free <= 0} onClick={() => setMora(n, b.mora + 1)}>+</button>
                </span>
              </div>
              <span className="fb-marker-status">{statusLabel}</span>
            </div>
          ))}
        </div>
      )}
      {note && <p className="fb-error">{note}</p>}
    </div>
  );
}

/** A typed amount of Mora, in millions. Keeps what you're typing until you finish. */
function MoraBox({ value, max, onChange }: { value: number; max: number; onChange: (mora: number) => void }) {
  const [text, setText] = useState<string | null>(null);
  return (
    <label className="fb-mora-box">
      <input
        inputMode="numeric"
        aria-label="Mora in millions"
        value={text ?? String(value)}
        onFocus={(e) => e.target.select()}
        onChange={(e) => {
          const digits = e.target.value.replace(/\D/g, '');
          setText(digits);
          if (digits !== '') onChange(Math.min(max, Number(digits)));
        }}
        onBlur={() => setText(null)}
      />
      <span>M</span>
    </label>
  );
}

const slotLabel = (game: FontaineGame, slot: number) =>
  slot === SMALLER_THAN_ALL ? 'Smaller than all' : formatNumber(game.slots[slot].guess!);

/** One Slot on a phone: odds, the Guess, who wrote it, and every Bet on it. */
function SlotRow({ game, index, mine, me }: { game: FontaineGame; index: number; mine?: Bet[]; me?: Player }) {
  const slot = game.slots[index];
  const byName = (id: string) => game.players.find((p) => p.deviceId === id)?.name ?? '?';
  const markers = game.players.flatMap((p) => {
    const list = me && p.deviceId === me.deviceId && mine ? mine : (game.bets[p.deviceId] ?? []);
    return list.filter((b) => b.slot === index).map((b, n) => ({ p, mora: b.mora, key: `${p.deviceId}-${n}` }));
  });
  return (
    <>
      <span className="fb-phone-odds">{ODDS[index]}:1</span>
      <span className="fb-phone-slot-guess">
        {slotLabel(game, index)}
        {slot.by.length > 0 && <small>{slot.by.map(byName).join(', ')}</small>}
      </span>
      <span className="fb-phone-markers">
        {markers.map((m) => (
          <span key={m.key} className="fb-mini-marker" style={color(m.p)} title={m.p.name}>
            <i>{m.p.name.slice(0, 1).toUpperCase()}</i>
            {m.mora > 0 && <b>{formatMora(m.mora)}</b>}
          </span>
        ))}
      </span>
    </>
  );
}

/** Phones: every Slot with every Bet; at the reveal, the Winning Slot is highlighted. */
function SlotList({ game }: { game: FontaineGame }) {
  const revealed = game.step === 'revealed';
  return (
    <ul className="fb-phone-slots fb-narrow-only">
      {game.slots.map((_, i) =>
        !canBetOn(game.slots, i) ? null : (
          <li key={i} className={`fb-phone-slot ${revealed ? (game.winningSlot === i ? 'fb-slot-won' : 'fb-slot-lost') : ''}`}>
            <SlotRow game={game} index={i} />
          </li>
        ),
      )}
    </ul>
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
          {slotLabel(game, b.slot)} at {ODDS[b.slot]}:1
          {b.mora > 0 && <> with {formatMora(b.mora)}</>}
        </li>
      ))}
    </ul>
  );
}

function Revealed({ game, me }: { game: FontaineGame; me: Player }) {
  const change = game.payouts[me.deviceId] ?? 0;
  return (
    <div className="fb-phone-center fb-revealed">
      <p className="fb-dim">The Answer</p>
      <p className="fb-phone-answer">{formatNumber(game.answer ?? 0)}</p>
      {game.current?.source && <p className="fb-dim">{game.current.source}</p>}
      <p className={`fb-phone-change ${change > 0 ? 'fb-up' : change < 0 ? 'fb-down' : ''}`}>
        {change > 0 ? `+${formatMora(change)}` : change < 0 ? formatMora(change) : 'No change'}
      </p>
    </div>
  );
}

// ---------- Everyone ----------

/** Phones: every Player's Stash and what they're up to; tap one holding things up to Bonk them. */
function PlayerList({ game, me, bonks }: { game: FontaineGame; me: Player; bonks: Bonks }) {
  return (
    <section className="fb-narrow-only">
      <ul className="fb-player-list">
        {ranking(game.players).map(({ player: p }) => {
          const change = game.step === 'revealed' ? (game.payouts[p.deviceId] ?? 0) : 0;
          return (
            <li key={p.deviceId} style={color(p)} {...bonkable(bonks, p.deviceId, p.deviceId === me.deviceId ? 'fb-me' : '')}>
              <span className="fb-player-list-name">{p.name}{p.deviceId === me.deviceId ? ' (you)' : ''}</span>
              <span className="fb-dim">{playerStatus(game, p)}</span>
              <span className="fb-player-list-mora">
                {change !== 0 && <small className={change > 0 ? 'fb-up' : 'fb-down'}>{change > 0 ? '+' : ''}{formatMora(change)}</small>}
                <img src={MORA_ICON} alt="" />{formatMora(p.stash)}
              </span>
            </li>
          );
        })}
      </ul>
      {game.step === 'betting' && game.players.some((p) => bonks.canBonk(p.deviceId)) && (
        <p className="fb-bonk-hint">Tap someone who hasn’t placed both Bet Markers to Bonk them.</p>
      )}
    </section>
  );
}
