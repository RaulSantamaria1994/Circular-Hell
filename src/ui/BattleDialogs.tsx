import { type ReactNode, useState } from "react";
import {
  type BattleRound,
  type BattleSide,
  countUnits,
  decider,
  type GameView,
  type PlayerId,
  RULES,
  roundsToPlan,
  type Side,
  sideOf,
  TACTICS,
  type TacticId,
  UNIT_TYPES,
  type Units,
} from "../engine/index.ts";
import { choiceTips, endTip, roundTips } from "./battleGuide.ts";
import {
  BEATS_TEXT,
  chooseText,
  dieNote,
  improvised,
  lossText,
  orderText,
  STANCE_TEXT,
  TACTIC_TEXT,
  tacticNotes,
  VERSION_TEXT,
  versionText,
  wallsText,
} from "./battleText.ts";
import { Dialog } from "./Dialog.tsx";
import type { LessonId } from "./guide.ts";
import { Die, Icon } from "./icons.tsx";
import { battleId } from "./plan.ts";
import {
  type BattleEvent,
  type Heard,
  reportCues,
  roundCues,
  sideSeen,
  wasHeard,
} from "./sound.ts";
import {
  capital,
  LOST_TEXT,
  playerName,
  plural,
  resourceText,
  sectorName,
  toPlayer,
  UNIT_TEXT,
} from "./text.ts";
import { type Phase, shownFace, type Throw, useThrow } from "./useThrow.ts";

const SIDES: Side[] = ["attack", "defense"];

/** Quién lucha en cada bando. Sin tropas, un Bastión lucha como un guardián de su dueño. */
type Fighters = Record<Side, PlayerId | null>;

function Troops({ units }: { units: Units }) {
  return (
    <span className="troops">
      {UNIT_TYPES.filter((type) => units[type] > 0).map((type) => (
        <span key={type}>
          <Icon name={type} size={24} />
          {plural(units[type], UNIT_TEXT[type].name, UNIT_TEXT[type].many)}
        </span>
      ))}
    </span>
  );
}

const diceOf = (round: BattleRound | undefined) =>
  round ? round.attack.dice.length + round.defense.dice.length : 0;

const THROW_TEXT: Record<Exclude<Phase, "landed">, string> = {
  ready: "Tirar los dados",
  shaking: "Suelta para tirar",
  rolling: "Ruedan los dados",
};

/** El botón de una ronda: primero tira los dados y después sigue. */
const ThrowButton = ({ throwing, next }: { throwing: Throw; next: string }) => (
  <button
    type="button"
    className={`primary sticky${throwing.landed ? "" : " throw"}`}
    {...throwing.hold}
    // biome-ignore lint/a11y/noAutofocus: es la acción principal del diálogo.
    autoFocus
    data-autofocus
  >
    {throwing.phase === "landed" ? next : THROW_TEXT[throwing.phase]}
  </button>
);

/**
 * Lo que ha sacado un bando en una ronda. La táctica y cada dado se tocan para saber qué han hecho.
 * Hasta que caen los dados no cuenta nada que dependa de ellos.
 */
function RoundPart({
  view,
  who,
  round,
  side,
  isGuard,
  throwing: { phase, tick, landed },
  order,
}: {
  view: GameView;
  who: PlayerId | null;
  round: BattleRound;
  side: Side;
  /** Lo defiende un guardián o un Bastión vacío. */
  isGuard: boolean;
  throwing: Throw;
  /** Cuántos dados caen antes que los suyos. */
  order: number;
}) {
  const [asked, setAsked] = useState<number | null>(null);
  const { tactic, version, beaten, dice, attack, guard, support, losses } = round[side];
  const faction = who === null ? null : view.players[who].faction;
  const stance = STANCE_TEXT[TACTICS[tactic].stance];
  return (
    <section className={`side ${faction ? `of-${faction}` : ""}`}>
      <h3>
        <Icon name={faction ?? "guardian"} size={22} /> {capital(playerName(view, who))}
      </h3>
      <details>
        <summary>
          <span>
            <b>{version ? VERSION_TEXT[version].name : improvised(tactic)}</b>
            {version && `, ${stance.toLowerCase()}`}
            {beaten && <em>Vencida</em>}
            {landed && round.superior === side && <em className="best">Superioridad</em>}
          </span>
        </summary>
        {(landed ? tacticNotes(round, side) : ["Lo que hace se sabe al tirar los dados."]).map(
          (note) => (
            <p key={note}>{note}</p>
          ),
        )}
      </details>
      <div className={`dice ${phase}`}>
        {dice.map((die, i) => {
          const shown = shownFace(die, order + i, phase, tick);
          return (
            <button
              key={i}
              type="button"
              className={phase === "rolling" && shown.thrown ? "settled" : undefined}
              disabled={!landed}
              aria-expanded={i === asked}
              onClick={() => setAsked(i === asked ? null : i)}
            >
              <Die {...die} {...shown} lost={landed ? die.lost : undefined} />
            </button>
          );
        })}
      </div>
      <p className="asked" aria-live="polite">
        {asked !== null && dieNote(round, side, dice[asked])}
      </p>
      {/* Ocupa su sitio antes de tirar, para que nada se mueva al caer los dados. */}
      <p className={landed ? "tally" : "tally untold"}>
        <span role="img" aria-label={plural(attack, "ataque", "ataques")}>
          <Icon name="trident" size={18} /> {attack}
        </span>
        <span role="img" aria-label={plural(guard, "defensa", "defensas")}>
          <Icon name="shield" size={18} /> {guard}
        </span>
        <span role="img" aria-label={plural(support, "apoyo", "apoyos")}>
          <Icon name="horn" size={18} /> {support}
        </span>
      </p>
      <p className={landed ? undefined : "untold"}>{lossText(losses, isGuard)}</p>
    </section>
  );
}

const Round = ({
  view,
  round,
  who,
  guards,
  mine,
  throwing,
}: {
  view: GameView;
  round: BattleRound;
  who: Fighters;
  guards: number;
  /** El bando de quien mira: sus dados caen primero. */
  mine: Side;
  throwing: Throw;
}) => (
  <div className="sides">
    <p className="ask">
      {throwing.landed
        ? "Toca una táctica o un dado para saber qué ha hecho."
        : "Mantén pulsado el botón para agitar los dados."}
    </p>
    {SIDES.map((side) => (
      <RoundPart
        key={side}
        view={view}
        who={who[side]}
        round={round}
        side={side}
        isGuard={guards > 0 && side === "defense"}
        throwing={throwing}
        order={side === mine ? 0 : round[mine].dice.length}
      />
    ))}
  </div>
);

/** El título de una ronda. No dice si es la última que se ha jugado. */
const roundTitle = (round: number, guards: number) =>
  `Ronda ${round} de ${guards > 0 ? 1 : RULES.battleRounds}`;

/** El tiempo que le queda a quien decide, a distancia. */
function TimeLeft({
  view,
  deciding,
  clock,
}: {
  view: GameView;
  deciding: boolean;
  clock?: ReactNode;
}) {
  if (!clock) return null;
  return (
    <p>
      {deciding ? "Te quedan" : `A ${playerName(view, decider(view))} le quedan`} {clock}
    </p>
  );
}

/** Lo que añade la guía de la primera partida. */
function Tips({ tips, legend = false }: { tips: string[]; legend?: boolean }) {
  if (tips.length === 0) return null;
  return (
    <aside className="tip" aria-label="Guía">
      {legend && (
        <ul>
          <li>
            <Icon name="trident" size={20} /> Mata una tropa
          </li>
          <li>
            <Icon name="shield" size={20} /> Para un tridente
          </li>
          <li>
            <Icon name="horn" size={20} /> Cuenta para la superioridad
          </li>
        </ul>
      )}
      {tips.map((tip) => (
        <p key={tip}>{tip}</p>
      ))}
    </aside>
  );
}

/** La batalla en curso de quien mira: el resultado de la última ronda y la elección de táctica. */
export function BattleChoice({
  view,
  deciding,
  whole,
  clock,
  lost = false,
  seen,
  heard,
  learned,
  onSeen,
  onChoose,
}: {
  view: GameView;
  /** Le toca elegir a quien mira. */
  deciding: boolean;
  /** Se ordenan de una vez las tácticas de todas las rondas que quedan. */
  whole: boolean;
  clock?: ReactNode;
  /** Sin conexión, la elección no llegaría al servidor. */
  lost?: boolean;
  /** Rondas cuyo resultado ya ha mirado. */
  seen: number;
  heard: Heard;
  /** Las lecciones aprendidas, si se sigue la guía. */
  learned?: LessonId[];
  onSeen: (rounds: number) => void;
  onChoose: (tactics: TacticId[]) => void;
}) {
  const { battle, viewer, active } = view;
  const [picks, setPicks] = useState<TacticId[]>([]);
  const mine = sideOf(view, viewer);
  const played = battle?.rounds.length ?? 0;
  const shown = battle?.rounds.at(-1);
  const throwing = useThrow({
    heard,
    battle: battleId(view),
    round: played > seen ? played - 1 : null,
    dice: diceOf(shown),
    cues: () => (shown && mine ? roundCues(shown, mine) : []),
    next: () => onSeen(played),
  });
  if (!battle || !mine) return null;

  const { rounds, guards } = battle;
  const target = view.sectors[battle.to];
  const who: Fighters = { attack: active, defense: target.owner };
  const armies: Record<Side, Units> = { attack: battle.units, defense: target.units };
  const title =
    mine === "attack"
      ? `Atacas ${toPlayer(view, target.owner)}`
      : `${playerName(view, active)} te ataca`;
  const waiting = playerName(view, who[mine === "attack" ? "defense" : "attack"]);
  const last = rounds.at(-1);
  const time = <TimeLeft view={view} deciding={deciding} clock={clock} />;

  if (last && rounds.length > seen)
    return (
      <Dialog title={roundTitle(rounds.length, guards)} className="battle">
        <Round
          key={rounds.length}
          view={view}
          round={last}
          who={who}
          guards={guards}
          mine={mine}
          throwing={throwing}
        />
        {learned && throwing.landed && <Tips tips={roundTips(last, mine)} />}
        {time}
        <ThrowButton throwing={throwing} next="Siguiente ronda" />
      </Dialog>
    );

  const needed = whole ? roundsToPlan(battle) : 1;
  const hand = battle.hands[mine].filter((id) => id !== null);
  const toggle = (id: TacticId) => {
    if (picks.includes(id)) setPicks(picks.filter((other) => other !== id));
    else if (needed === 1) setPicks([id]);
    else if (picks.length < needed) setPicks([...picks, id]);
  };
  const walls = wallsText(view, target);
  return (
    <Dialog title={title} className={rounds.length === 0 ? "battle coming" : "battle"}>
      <p>
        {sectorName(view, target)}. Ronda {rounds.length + 1} de{" "}
        {guards > 0 ? 1 : RULES.battleRounds}.{" "}
        {guards === 0 && "Si al acabar quedan defensores, el sector sigue siendo suyo."}
      </p>
      <div className="armies">
        {SIDES.map((side) => {
          const id = who[side];
          return (
            <p key={side} className={id === null ? "" : `of-${view.players[id].faction}`}>
              <b>{capital(playerName(view, id))}</b>
              <Troops
                units={
                  side === "defense" && guards > 0
                    ? { imp: 0, colossus: guards, hound: 0 }
                    : armies[side]
                }
              />
            </p>
          );
        })}
      </div>
      {walls && <p>{walls}</p>}
      {time}
      {lost && <p role="alert">{LOST_TEXT}</p>}
      {deciding ? (
        <>
          <p>
            {needed > 1
              ? `Toca ${needed} tácticas en el orden de las rondas. Nadie las verá hasta jugarlas.`
              : "Elige una táctica en secreto."}{" "}
            <small>{BEATS_TEXT}</small>
          </p>
          {learned && (
            <Tips tips={choiceTips(view, learned)} legend={!learned.includes("battle")} />
          )}
          <div className="choices tactics">
            {hand.map((id) => {
              const { stance, deck } = TACTICS[id];
              const { name, effect } = versionText(id, armies[mine]);
              const place = picks.indexOf(id);
              return (
                <button
                  key={id}
                  type="button"
                  className={stance}
                  aria-pressed={place >= 0}
                  disabled={lost}
                  onClick={() => toggle(id)}
                >
                  <Icon name={deck} size={28} />
                  <span>
                    <b>{TACTIC_TEXT[id]}</b> <em>{STANCE_TEXT[stance]}</em>
                    <small>
                      <b>{name}.</b> {effect} {orderText(id, armies[mine])}
                    </small>
                    {place >= 0 && <small>{chooseText(id, armies[mine])}</small>}
                  </span>
                  {place >= 0 && needed > 1 && <strong>{place + 1}</strong>}
                </button>
              );
            })}
          </div>
          <button
            type="button"
            className="primary sticky"
            disabled={lost || picks.length !== needed}
            onClick={() => {
              setPicks([]);
              onChoose(picks);
            }}
          >
            {needed === 1
              ? "Jugar táctica"
              : picks.length < needed
                ? `Faltan ${needed - picks.length}`
                : "Dar las órdenes"}
          </button>
        </>
      ) : (
        <p aria-live="polite">{waiting} elige su táctica.</p>
      )}
    </Dialog>
  );
}

function Outcome({ view, side, lost }: { view: GameView; side: BattleSide; lost: string }) {
  const { player, units, losses } = side;
  return (
    <p className={player === null ? "" : `of-${view.players[player].faction}`}>
      <b>{capital(playerName(view, player))}</b>
      <span>
        {countUnits(losses)} de {countUnits(units)} {lost}
      </span>
    </p>
  );
}

export function BattleReport({
  view,
  humans,
  battle,
  seen,
  heard,
  learned,
  deciding = false,
  clock,
  onClose,
}: {
  view: GameView;
  humans: boolean[];
  battle: BattleEvent;
  /** Rondas que ya ha visto quien mira: se empieza por la siguiente. */
  seen: number;
  heard: Heard;
  /** Las lecciones aprendidas, si se sigue la guía. */
  learned?: LessonId[];
  /** Le toca jugar a quien mira. */
  deciding?: boolean;
  clock?: ReactNode;
  onClose: () => void;
}) {
  const { attack, defense, attackerWins, rounds, guards, spoils, cards } = battle;
  const [shown, setShown] = useState(Math.min(seen, rounds.length - 1));
  const winner = attackerWins ? attack : defense;
  const name = capital(playerName(view, winner.player));
  const final = shown >= rounds.length - 1;
  const round = rounds[shown];
  const mine = sideSeen(battle, humans, view.viewer);
  const throwing = useThrow({
    heard,
    battle: battle.id,
    round: shown,
    dice: diceOf(round),
    cues: () => reportCues(battle, mine, shown),
    next: () => (final ? onClose() : setShown(shown + 1)),
  });
  /** Ya se sabe cómo ha acabado. */
  const ended = final && throwing.landed;
  /** Con todas las rondas tiradas se puede volver a cualquiera. Antes se sabría cuántas hay. */
  const told = rounds.every((_, i) =>
    i === shown ? throwing.landed : i < seen || wasHeard(heard, battle.id, i),
  );
  return (
    <Dialog
      title={
        ended ? (attackerWins ? `Gana ${name}` : `${name} resiste`) : roundTitle(shown + 1, guards)
      }
      onClose={onClose}
      className="battle report"
    >
      {round && (
        <Round
          // Otra clave que la del botón de abajo: son hermanos.
          key={`round-${shown}`}
          view={view}
          round={round}
          who={{ attack: attack.player, defense: defense.player }}
          guards={guards}
          mine={mine}
          throwing={throwing}
        />
      )}
      {told && rounds.length > 1 && (
        // Debajo de los dados, para que no se muevan al aparecer.
        <div className="segments">
          {rounds.map((_, i) => (
            <button key={i} type="button" aria-pressed={i === shown} onClick={() => setShown(i)}>
              Ronda {i + 1}
            </button>
          ))}
        </div>
      )}
      {ended && (
        <>
          <div className="armies">
            <Outcome view={view} side={attack} lost="bajas" />
            <Outcome view={view} side={defense} lost={guards > 0 ? "dados perdidos" : "bajas"} />
          </div>
          <p>
            {!attackerWins &&
              countUnits(attack.losses) < countUnits(attack.units) &&
              "Los atacantes vivos vuelven a su sector. "}
            {spoils > 0 && `${name} se lleva ${resourceText("souls", spoils)}. `}
            {cards > 0 && `${name} roba ${plural(cards, "carta", "cartas")} por su Coliseo. `}
          </p>
        </>
      )}
      {learned && round && throwing.landed && (
        <Tips tips={[...roundTips(round, mine), ...(ended ? [endTip(battle, mine)] : [])]} />
      )}
      <TimeLeft view={view} deciding={deciding} clock={clock} />
      <ThrowButton key={shown} throwing={throwing} next={final ? "Seguir" : "Siguiente ronda"} />
    </Dialog>
  );
}
