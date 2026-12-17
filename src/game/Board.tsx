// The board everyone sees: the Question, who is still guessing, the Slots with every Bet,
// every Stash, and Final Results. Shared by the Host page and the Player page on a PC.
import '@fontsource/cinzel/600.css';
import type { CSSProperties, KeyboardEvent, ReactNode } from 'react';
import {
  CHIP_VALUES, ODDS, QUESTIONS_PER_BATTLE, SMALLER_THAN_ALL, adjustStash, canBetOn, formatMora, formatNumber, ranking, removePlayer, toChips,
  type Bet, type FontaineGame, type Player, type RecordScore,
} from './rules';
import { ART, MORA_ICON, type Bonks } from './useFontaine';
import './fontaine.css';

export type Run = (rule: (g: FontaineGame) => FontaineGame | string) => void;

const color = (p: Player) => ({ '--player': p.color }) as CSSProperties;

/** Props that make an element Bonk a Player on click or Enter, and shake when they're Bonked. */
export function bonkable(bonks: Bonks, deviceId: string, base: string) {
  const can = bonks.canBonk(deviceId);
  const className = `${base}${can ? ' fb-bonkable' : ''}${bonks.shaking.has(deviceId) ? ' fb-shake' : ''}`;
  if (!can) return { className };
  return {
    className,
    role: 'button',
    tabIndex: 0,
    title: 'Bonk to hurry them up',
    onClick: () => bonks.bonk(deviceId),
    onKeyDown: (e: KeyboardEvent) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), bonks.bonk(deviceId)),
  };
}

export function QuestionHeader({ game }: { game: FontaineGame }) {
  if (!game.current) return null;
  return (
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
  );
}

export function Lobby({ game, children }: { game: FontaineGame; children?: ReactNode }) {
  return (
    <main className="fb-lobby">
      <img className="fb-lobby-art" src={ART.neuvillette} alt="" />
      <div className="fb-lobby-text">
        <img src={ART.emblem} alt="" className="fb-emblem" />
        <h1>Fontaine Betting Battle</h1>
        <p>Guess the number. Bet on the closest Guess without going over.</p>
        {game.setName && <p className="fb-lobby-set">Question Set: <strong>{game.setName}</strong></p>}
        {children}
        <RecordLine record={game.record} />
        <ul className="fb-lobby-players">
          {game.players.map((p) => (
            <li key={p.deviceId} style={color(p)}>{p.name}</li>
          ))}
          {game.players.length === 0 && <li className="fb-dim">Waiting for Players…</li>}
        </ul>
      </div>
    </main>
  );
}

export function GuessStatus({ game, bonks, viewerId }: { game: FontaineGame; bonks: Bonks; viewerId?: string }) {
  const waiting = game.players.some((p) => bonks.canBonk(p.deviceId));
  return (
    <section className="fb-guess-status">
      <p>Players are entering their Guesses</p>
      <ul>
        {game.players.filter((p) => !p.sittingOut).map((p) => {
          const done = p.deviceId in game.guesses;
          return (
            <li key={p.deviceId} style={color(p)} {...bonkable(bonks, p.deviceId, done ? 'fb-done' : '')}>
              {p.name}{p.deviceId === viewerId ? ' (you)' : ''} {done ? '✓' : '…'}
            </li>
          );
        })}
      </ul>
      {waiting && <p className="fb-bonk-hint">Tap someone still guessing to Bonk them.</p>}
    </section>
  );
}

/** The viewer's own Bets while they can still change them: the Slots and their own Markers become clickable. */
export interface BoardBetting {
  deviceId: string;
  /** The viewer's Bets as on their screen, which can be ahead of the game's. */
  bets: Bet[];
  /** Bets are open and a Bet Marker is left to place. */
  canPlace: boolean;
  place: (slot: number) => void;
  pickUp: (index: number) => void;
}

export function Board({ game, betting }: { game: FontaineGame; betting?: BoardBetting }) {
  const revealed = game.step === 'revealed';
  const editable = !!betting && game.step === 'betting';
  const betsOf = (p: Player) => (betting && p.deviceId === betting.deviceId ? betting.bets : (game.bets[p.deviceId] ?? []));
  return (
    <section className="fb-board-wrap">
      <div className="fb-board">
        {game.slots.map((slot, i) => {
          const open = i === SMALLER_THAN_ALL || slot.guess !== null;
          const bets = game.players
            .flatMap((p) => betsOf(p).map((b, n) => ({ player: p, mora: b.mora, n, slot: b.slot })))
            .filter((b) => b.slot === i);
          const won = revealed && game.winningSlot === i;
          const clickable = editable && betting.canPlace && canBetOn(game.slots, i);
          const place = () => clickable && betting.place(i);
          return (
            <div
              key={i}
              className={`fb-slot ${open ? '' : 'fb-slot-empty'} ${won ? 'fb-won' : ''} ${revealed && !won ? 'fb-lost' : ''} ${i === SMALLER_THAN_ALL ? 'fb-smaller' : ''} ${clickable ? 'fb-slot-clickable' : ''}`}
              {...(clickable && {
                role: 'button',
                tabIndex: 0,
                title: 'Place a Bet Marker here',
                onClick: place,
                onKeyDown: (e: KeyboardEvent) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), place()),
              })}
            >
              <div className="fb-odds">{ODDS[i]} : 1</div>
              <div className="fb-slot-guess" style={{ '--len': slot.guess !== null ? Math.max(6, formatNumber(slot.guess).length) : 6 } as CSSProperties}>
                {i === SMALLER_THAN_ALL ? <span className="fb-smaller-label">Smaller than all</span> : slot.guess !== null ? formatNumber(slot.guess) : ''}
              </div>
              <div className="fb-guessers">
                {slot.by.map((id) => {
                  const p = game.players.find((pl) => pl.deviceId === id);
                  return p && <span key={id} style={color(p)}>{p.name}</span>;
                })}
              </div>
              <div className="fb-bets">
                {bets.map((b) => {
                  const mine = editable && b.player.deviceId === betting.deviceId;
                  return (
                    <span key={`${b.player.deviceId}-${b.n}`} className="fb-marker" style={color(b.player)} title={b.player.name}>
                      <i>{b.player.name.slice(0, 1).toUpperCase()}</i>
                      {mine && (
                        <button
                          className="fb-pick-up-x"
                          title="Pick up this Bet Marker"
                          aria-label="Pick up this Bet Marker"
                          onClick={(e) => {
                            e.stopPropagation();
                            betting.pickUp(b.n);
                          }}
                          onKeyDown={(e) => e.stopPropagation()}
                        >
                          ×
                        </button>
                      )}
                      <MoraChips mora={b.mora} />
                    </span>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
      <ChipKey />
    </section>
  );
}

/** Mora on a Bet, as piles of Mora Chips: one pile per value, never a number. */
export function MoraChips({ mora }: { mora: number }) {
  const chips = toChips(mora);
  if (chips.length === 0) return null;
  return (
    <span className="fb-chips">
      {CHIP_VALUES.filter((v) => chips.includes(v)).map((v) => (
        <span key={v} className="fb-pile">
          {chips.filter((c) => c === v).map((_, n) => <i key={n} className={`fb-chip fb-chip-${v}`} />)}
        </span>
      ))}
    </span>
  );
}

/** What each Mora Chip is worth. */
function ChipKey() {
  return (
    <div className="fb-chip-key" aria-label="Mora Chip values">
      {[...CHIP_VALUES].reverse().map((v) => (
        <span key={v}><i className={`fb-chip fb-chip-${v}`} />{formatMora(v)}</span>
      ))}
    </div>
  );
}

export function RecordLine({ record, fresh }: { record: RecordScore; fresh?: boolean }) {
  return (
    <p className={`fb-record${fresh ? ' fb-record-new' : ''}`}>
      {fresh ? 'New Record Score!' : 'Record Score:'} <img src={MORA_ICON} alt="" /><strong>{formatMora(record.score)}</strong> by {record.names.join(' & ')} on {record.date}
    </p>
  );
}

/** What a Player is up to, as shown under their Stash. */
export function playerStatus(game: FontaineGame, player: Player) {
  if (player.sittingOut) return 'Next Question';
  if (game.step === 'guessing') return player.deviceId in game.guesses ? 'Guessed' : 'Guessing…';
  if (game.step === 'betting') return `${(game.bets[player.deviceId] ?? []).length}/2 Bets`;
  return '';
}

/** Every Stash. With `run`, the Host can adjust Stashes and remove Players. */
export function StashBar({ game, bonks, viewerId, run }: { game: FontaineGame; bonks: Bonks; viewerId?: string; run?: Run }) {
  return (
    <div className="fb-stashes">
      {game.players.map((p) => (
        <StashCard key={p.deviceId} game={game} player={p} bonks={bonks} isViewer={p.deviceId === viewerId} run={run} />
      ))}
    </div>
  );
}

function StashCard({ game, player, bonks, isViewer, run }: { game: FontaineGame; player: Player; bonks: Bonks; isViewer: boolean; run?: Run }) {
  const change = game.step === 'revealed' ? game.payouts[player.deviceId] : undefined;
  const status = playerStatus(game, player);
  const remove = () => {
    if (window.confirm(`Remove ${player.name}? Their Stash leaves with them.`)) run?.((g) => removePlayer(g, player.deviceId));
  };
  return (
    <div style={color(player)} {...bonkable(bonks, player.deviceId, `fb-stash${isViewer ? ' fb-stash-me' : ''}`)}>
      <span className="fb-stash-name">{player.name}{isViewer ? ' (you)' : ''}</span>
      <span className="fb-stash-mora">
        <img src={MORA_ICON} alt="" />
        {formatMora(player.stash)}
      </span>
      {change !== undefined && change !== 0 && (
        <span className={`fb-change ${change > 0 ? 'fb-up' : 'fb-down'}`}>{change > 0 ? '+' : ''}{formatMora(change)}</span>
      )}
      {status && <span className="fb-stash-status">{status}</span>}
      {run && (
        <span className="fb-adjust" onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}>
          <button className="ghost" title="Take 1M" onClick={() => run((g) => adjustStash(g, player.deviceId, -1))}>−</button>
          <button className="ghost" title="Give 1M" onClick={() => run((g) => adjustStash(g, player.deviceId, 1))}>+</button>
          <button className="ghost fb-remove" title={`Remove ${player.name}`} onClick={remove}>×</button>
        </span>
      )}
    </div>
  );
}

export function FinalResults({ game }: { game: FontaineGame }) {
  const ranked = ranking(game.players);
  const podium = [2, 1, 3].map((place) => ranked.filter((r) => r.place === place));
  return (
    <main className="fb-final">
      <img className="fb-final-art" src={ART.furina} alt="" />
      <div className="fb-final-body">
        <h1>The verdict</h1>
        <RecordLine record={game.record} fresh={game.newRecord} />
        <div className="fb-podium">
          {podium.map((group, i) =>
            group.length === 0 ? <div key={i} /> : (
              <div key={i} className={`fb-step fb-place-${group[0].place}`}>
                {group.map(({ player }) => (
                  <div key={player.deviceId} className="fb-podium-name" style={color(player)}>
                    {player.name}
                    <span title="Score"><img src={MORA_ICON} alt="" />{formatMora(player.stash)}</span>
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
              <li key={player.deviceId} value={place}>{player.name}: Score {formatMora(player.stash)}</li>
            ))}
          </ol>
        )}
      </div>
    </main>
  );
}
