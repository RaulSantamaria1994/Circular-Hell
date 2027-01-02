import { type CSSProperties, useEffect, useLayoutEffect, useMemo, useState } from "react";
import {
  type Action,
  CARDS,
  type CardId,
  cardPrice,
  countUnits,
  eliteOf,
  isAnchored,
  isRepeated,
  isWheelHeld,
  leadingSpin,
  nextHarvest,
  noUnits,
  pickerOf,
  RULES,
  type SpinRing,
  soulsOn,
  spinLimit,
  type Units,
  type WheelFace,
  whyNot,
} from "../engine/index.ts";
import { DemonFace, Engraving, Portrait } from "./art.tsx";
import { setTension, tensionOf, volumeNow } from "./audio.ts";
import { BattleChoice, BattleReport } from "./BattleDialogs.tsx";
import { Board } from "./Board.tsx";
import { wallsText } from "./battleText.ts";
import { Clock } from "./Clock.tsx";
import { Dialog } from "./Dialog.tsx";
import { Ending } from "./Ending.tsx";
import { GuidePanel } from "./GuidePanel.tsx";
import { LESSONS, lessonOf, promptOf } from "./guide.ts";
import { Hand } from "./Hand.tsx";
import { HelpDialog, type Sheet, Why } from "./HelpPanel.tsx";
import { because } from "./help.ts";
import { Icon } from "./icons.tsx";
import { Missions, ReadyMissions } from "./Missions.tsx";
import { type Show, useShows } from "./motion.ts";
import { Powers } from "./Powers.tsx";
import {
  battleId,
  cardLabels,
  type Intent,
  marchLabels,
  oddsLabel,
  oddsOf,
  percent,
  previewOf,
} from "./plan.ts";
import { SectorPanel } from "./SectorPanel.tsx";
import { SinChoice, Sins, SinTag } from "./Sins.tsx";
import { SoundPanel } from "./SoundPanel.tsx";
import { keepHeard } from "./storage.ts";
import {
  AIM_TEXT,
  CARD_TEXT,
  cardPriceText,
  eventText,
  FACTION_TEXT,
  LOST_TEXT,
  MISSION_TEXT,
  playerName,
  RING_TEXT,
  resourceText,
  SKILL_TEXT,
  sectorName,
  sideText,
  spinText,
  TAB_TEXT,
  type Tab,
  toPlayer,
  UNIT_TEXT,
  unitsText,
} from "./text.ts";
import type { MatchControls, Pace } from "./useMatch.ts";
import { seatText } from "./useRoom.ts";
import { BidPanel, RingChoice, WheelDialog } from "./Wheel.tsx";

const NONE: Intent = { type: "none" };

export function Game({
  game,
  room = "",
  pace,
  onExit,
  onRules,
  onRematch,
}: {
  game: MatchControls;
  /** La sala, en una partida a distancia. */
  room?: string;
  /** Velocidad de la IA, si se puede elegir. */
  pace?: { now: Pace; set: (pace: Pace) => void };
  onExit: () => void;
  onRules: () => void;
  onRematch: () => void;
}) {
  const { view, turnOf, handoff, battle, over, online } = game;
  const picking = !over && pickerOf(view) !== null;
  /** Toca elegir pecado a alguien de esta pantalla. Los turnos empiezan después. */
  const choosing = picking && game.myTurn;
  const myTurn = game.myTurn && !picking;
  const clock = online?.until != null && !over && <Clock until={online.until} />;
  const [selected, setSelected] = useState<number | null>(null);
  const [marching, setMarching] = useState<Units>(noUnits);
  const [intent, setIntent] = useState<Intent>(NONE);
  // A distancia el turno se puede acabar solo, con algo a medio preparar.
  if (!myTurn && intent.type !== "none") setIntent(NONE);
  const [tab, setTab] = useState<Tab>("missions");
  const [mixing, setMixing] = useState(false);
  const [chronicle, setChronicle] = useState(false);
  /** Las rondas que se han mirado de una batalla. La última puede jugarse sola, sin haberla visto. */
  const [watched, setWatched] = useState({ battle: 0, rounds: 0 });
  const seenOf = (id: number) => (watched.battle === id ? watched.rounds : 0);
  const [heard] = useState(() => keepHeard(room, view.battle !== null));
  const tension = tensionOf(view);
  useEffect(() => setTension(tension), [tension]);
  useEffect(() => () => setTension(null), []);
  // La portada y la sala son más largas que la pantalla: la partida se abre por el tablero.
  useLayoutEffect(() => {
    window.scrollTo(0, 0);
  }, []);
  /** Si la elección de pecado está abierta, y en qué momento se decidió. */
  const [choice, setChoice] = useState({ at: "", open: true });
  const choiceAt = `${view.round} ${turnOf}`;
  const [sheet, setSheet] = useState<Sheet | null>(null);
  // Con una batalla que leer o el dispositivo por pasar, el tablero está tapado.
  const covered = battle !== null || handoff !== null;
  const shows = useShows(view, covered);
  const me = view.players[view.viewer];
  const sector = selected === null ? null : view.sectors[selected];

  const select = (id: number | null) => {
    setIntent(NONE);
    setSelected(id);
    const picked = id === null ? null : view.sectors[id];
    setMarching(picked?.owner === view.viewer ? { ...picked.units } : noUnits());
  };
  const send = (action: Action, keep: number | null = null) => {
    game.dispatch(action);
    setIntent(NONE);
    setSelected(keep);
    setMarching(noUnits());
  };

  const targets = useMemo(() => {
    if (!myTurn) return new Map<number, string>();
    if (intent.type === "pick") return cardLabels(view, intent.card, intent.first);
    if (intent.type === "attack")
      return new Map([[intent.action.to, oddsLabel(view, intent.action.to, intent.action.units)]]);
    if (intent.type === "none" && selected !== null && countUnits(marching) > 0)
      return marchLabels(view, selected, marching);
    return new Map<number, string>();
  }, [view, myTurn, intent, selected, marching]);

  const pick = (id: number) => {
    if (intent.type === "pick") {
      if (!targets.has(id)) return;
      const { card, first } = intent;
      if (CARDS[card].aim === "sector") send({ type: "card", card, target: { sector: id } });
      else if (first === null) setIntent({ ...intent, first: id });
      else send({ type: "card", card, target: { sector: first, sector2: id } });
      return;
    }
    if (intent.type === "none" && selected !== null && targets.has(id)) {
      const action = { type: "march", from: selected, to: id, units: marching } as const;
      if (oddsOf(view, id, marching) !== null || !view.sectors[id].revealed)
        setIntent({ type: "attack", action });
      else send(action, id);
      return;
    }
    select(id === selected ? null : id);
  };

  const play = (card: CardId) => {
    setSelected(null);
    const { aim } = CARDS[card];
    if (aim === "spin" || aim === "sense")
      setIntent({ type: "spin", card, ring: looseRing(view, card), steps: 1 });
    else if (aim === "ring") setIntent({ type: "ring", card, ring: looseRing(view, card) });
    else if (aim === "mission") setIntent({ type: "mission", card });
    else setIntent({ type: "pick", card, first: null });
  };

  const bidFor = (face: WheelFace) => {
    setSheet(null);
    setSelected(null);
    setIntent({ type: "bid", face });
  };

  const last = view.events.at(-1);
  const bought = last?.type === "buy" && last.player === view.viewer ? me.hand.at(-1) : null;
  const lines = view.events
    .map((event) => ({ id: event.id, text: eventText(view, event) }))
    .filter((line) => line.text !== null);
  const status = over
    ? "La partida ha terminado."
    : (game.error ??
      (bought
        ? `Te ha tocado ${CARD_TEXT[bought].name}.`
        : myTurn && lines.length === 0
          ? "Tu turno."
          : lines.at(-1)?.text));
  const income = nextHarvest(view, view.viewer);
  const price = cardPrice(me.faction);
  const cantBuy = whyNot(view, { type: "buy" });
  const cantTwist = whyNot(view, { type: "twist", ring: looseRing(view, null), spin: 1 });
  const lesson = game.guide && !over ? lessonOf(game.guide) : undefined;
  const confirming = intent.type === "attack";
  const ready = targets.size > 0;
  const prompt =
    lesson && promptOf(lesson, { view, myTurn: game.myTurn, sector, ready, tab, confirming });

  // En la primera partida, antes se lee de qué va el juego.
  const choiceOpen =
    choosing && !battle && (choice.at === choiceAt ? choice.open : lesson !== "goal");

  return (
    <main className={`game of-${me.faction}`}>
      <Rivals game={game} onAsk={setSheet} />

      <div className="stage">
        <Board
          view={view}
          selected={intent.type === "pick" ? intent.first : selected}
          targets={targets}
          hints={intent.type === "none" ? prompt?.hints : undefined}
          preview={previewOf(view, intent)}
          shows={shows}
          covered={covered}
          onPick={pick}
        />
        <p className="status" aria-live="polite">
          {status}
        </p>
      </div>

      <aside className="desk">
        <div className="purse">
          <button
            type="button"
            className="wealth"
            aria-haspopup="dialog"
            aria-label={`Tu ficha. Almas: ${me.souls}, más ${income.souls} en la próxima cosecha. Azufre: ${me.brimstone}, más ${income.brimstone}.${myTurn ? ` Acciones: ${view.actionsLeft}.` : ""}`}
            onClick={() => setSheet(view.viewer)}
          >
            <span>
              {/* Con otra clave, el número salta cada vez que cambia. */}
              <Icon name="souls" size={22} /> <b key={me.souls}>{me.souls}</b>{" "}
              <small>+{income.souls}</small>
            </span>
            <span>
              <Icon name="brimstone" size={22} /> <b key={me.brimstone}>{me.brimstone}</b>{" "}
              <small>+{income.brimstone}</small>
            </span>
            {myTurn && (
              <span className="pips">
                {Array.from(
                  { length: Math.max(RULES.actionsPerTurn, view.actionsLeft) },
                  (_, i) => (
                    <i key={i} className={i < view.actionsLeft ? "full" : ""} />
                  ),
                )}
              </span>
            )}
          </button>
          {myTurn && (
            <button
              type="button"
              className="undo"
              aria-label="Deshacer"
              title="Deshacer tu última acción"
              disabled={!game.undo}
              onClick={() => {
                game.undo?.();
                select(null);
              }}
            >
              <Icon name="undo" size={24} />
            </button>
          )}
          <button
            type="button"
            className="primary"
            disabled={!game.myTurn}
            onClick={() =>
              choosing ? setChoice({ at: choiceAt, open: true }) : send({ type: "endTurn" })
            }
          >
            {choosing
              ? "Elegir pecado"
              : myTurn
                ? "Acabar turno"
                : `${picking ? "Elige" : "Juega"} ${playerName(view, turnOf)}`}
            {clock}
          </button>
        </div>

        {lesson && prompt && (
          <GuidePanel
            lesson={lesson}
            now={prompt.now}
            onRead={game.myTurn ? () => game.read(lesson) : undefined}
            onStop={game.stopGuide}
          />
        )}
        {myTurn && intent.type === "none" && <ReadyMissions view={view} onAction={send} />}
        <IntentPanel
          view={view}
          intent={intent}
          onChange={setIntent}
          onCancel={() => setIntent(NONE)}
          onConfirm={send}
        />
        {intent.type === "none" && sector && (
          <SectorPanel
            view={view}
            sector={sector}
            myTurn={myTurn}
            marching={marching}
            canMarch={targets.size > 0}
            onMarching={setMarching}
            onAction={(action) => send(action, sector.id)}
            onClose={() => select(null)}
          />
        )}
        {intent.type === "none" && !sector && game.gathered && (
          <p>Se elige a la vista de todos. Tus cartas y misiones vuelven en tu turno.</p>
        )}
        {intent.type === "none" && !sector && !game.gathered && (
          <>
            {myTurn && (
              <div className="orders">
                <button
                  type="button"
                  disabled={cantBuy !== null}
                  aria-label={`Comprar carta por ${cardPriceText(me.faction)}`}
                  onClick={() => {
                    send({ type: "buy" });
                    setTab("hand");
                  }}
                >
                  <Icon name="cards" /> Comprar carta:{" "}
                  {(["souls", "brimstone"] as const)
                    .filter((resource) => price[resource] > 0)
                    .map((resource) => (
                      <span key={resource} className="price">
                        {price[resource]} <Icon name={resource} size={16} />
                      </span>
                    ))}
                </button>
                {me.faction === "leviatan" && (
                  <button
                    type="button"
                    disabled={cantTwist !== null}
                    onClick={() =>
                      setIntent({ type: "spin", card: null, ring: looseRing(view, null), steps: 1 })
                    }
                  >
                    <Icon name="spin" /> Girar un anillo gratis
                  </button>
                )}
                <button type="button" onClick={() => bidFor(leadingSpin(view))}>
                  <Icon name="spin" /> Pujar por la rueda
                </button>
                <Why>{because("Comprar carta", cantBuy)}</Why>
                {me.faction === "leviatan" && <Why>{because("Girar un anillo", cantTwist)}</Why>}
                <p>Toca un sector tuyo para marchar, invocar, construir o mejorar un edificio.</p>
              </div>
            )}
            {myTurn && <Sins view={view} onAction={send} />}
            <div className="segments">
              {(Object.keys(TAB_TEXT) as Tab[]).map((id) => (
                <button key={id} type="button" aria-pressed={id === tab} onClick={() => setTab(id)}>
                  {TAB_TEXT[id]}
                  {id === "hand" && ` ${me.hand.length}`}
                </button>
              ))}
            </div>
            {tab === "missions" && <Missions view={view} myTurn={myTurn} onAction={send} />}
            {tab === "hand" && (
              <Hand view={view} myTurn={myTurn} bought={bought ?? null} onPlay={play} />
            )}
            {tab === "powers" && <Powers view={view} myTurn={myTurn} onAction={send} />}
          </>
        )}
        <nav className="tools">
          <button type="button" className="quiet" onClick={() => setChronicle(true)}>
            Crónica
          </button>
          <button type="button" className="quiet" onClick={onRules}>
            Reglas
          </button>
          {pace && (
            <button
              type="button"
              className="quiet"
              aria-pressed={pace.now === "fast"}
              onClick={() => pace.set(pace.now === "fast" ? "normal" : "fast")}
            >
              IA rápida
            </button>
          )}
          <button type="button" className="quiet" onClick={() => setMixing(true)}>
            {volumeNow().on ? "Sonido" : "Sin sonido"}
          </button>
          <button type="button" className="quiet" onClick={onExit}>
            Salir
          </button>
        </nav>
      </aside>

      {shows
        .filter(({ loot }) => loot.length > 0)
        .map((show) => (
          <Loot key={show.id} loot={show.loot} />
        ))}
      {battle && !over && (
        <BattleReport
          key={battle.id}
          view={view}
          humans={game.humans}
          battle={battle}
          seen={seenOf(battle.id)}
          heard={heard}
          learned={game.guide}
          deciding={game.myTurn}
          clock={clock}
          onClose={game.closeBattle}
        />
      )}
      {view.battle && game.fighting && (
        <BattleChoice
          key={battleId(view)}
          view={view}
          deciding={myTurn}
          whole={game.whole}
          clock={clock}
          lost={online?.lost}
          seen={seenOf(battleId(view))}
          heard={heard}
          learned={game.guide}
          onSeen={(rounds) => setWatched({ battle: battleId(view), rounds })}
          onChoose={(tactics) => send({ type: "tactic", tactics })}
        />
      )}
      {choiceOpen && (
        <SinChoice
          key={choiceAt}
          view={view}
          chooser={turnOf}
          clock={clock}
          tip={lesson === "sin" ? LESSONS.sin.text : undefined}
          onPick={(sin) => send({ type: "pick", sin })}
          onLook={() => setChoice({ at: choiceAt, open: false })}
        />
      )}
      {handoff !== null && (
        <Dialog
          title={`Pasa el dispositivo a ${playerName(view, handoff)}`}
          className={`handoff of-${view.players[handoff].faction}`}
        >
          <Portrait faction={view.players[handoff].faction} />
          <p>Ronda {view.round}. Nadie más debería mirar.</p>
          <button
            type="button"
            className="primary"
            onClick={() => {
              select(null);
              setSheet(null);
              game.takeDevice();
            }}
          >
            Soy {playerName(view, handoff)}
          </button>
        </Dialog>
      )}
      {sheet === "wheel" && (
        <WheelDialog
          view={view}
          onPick={myTurn && !view.battle ? bidFor : undefined}
          onClose={() => setSheet(null)}
        />
      )}
      {sheet !== null && sheet !== "wheel" && (
        <HelpDialog view={view} sheet={sheet} onClose={() => setSheet(null)} />
      )}
      {chronicle && (
        <Dialog title="Crónica" onClose={() => setChronicle(false)}>
          <ol className="chronicle">
            {lines.toReversed().map((line) => (
              <li key={line.id}>{line.text}</li>
            ))}
          </ol>
          <button type="button" className="primary sticky" onClick={() => setChronicle(false)}>
            Volver
          </button>
        </Dialog>
      )}
      {mixing && <SoundPanel onClose={() => setMixing(false)} />}
      {online && !over && (online.away || online.lost) && (
        <div className="notice" role="alert">
          <p>
            {online.lost
              ? LOST_TEXT
              : online.returning
                ? "Se te ha acabado el tiempo. Vuelves en el turno siguiente."
                : "La IA está jugando por ti."}
          </p>
          {!online.lost && !online.returning && (
            <button type="button" className="primary" onClick={online.back}>
              Seguir yo
            </button>
          )}
        </div>
      )}
      {over && <Ending game={game} onExit={onExit} onRematch={onRematch} />}
    </main>
  );
}

/** La cosecha, que va de cada sector a la bolsa. Sale de donde está cada cosa en la pantalla. */
function Loot({ loot }: { loot: Show["loot"] }) {
  const [paths, setPaths] = useState<CSSProperties[]>([]);
  useLayoutEffect(() => {
    const middle = (selector: string) => {
      const box = document.querySelector(selector)?.getBoundingClientRect();
      return box ? [box.x + box.width / 2, box.y + box.height / 2] : [0, 0];
    };
    setPaths(
      loot.map(({ sector, resource }, i) => {
        const [x, y] = middle(`[data-sector="${sector}"] .upright`);
        const [toX, toY] = middle(`.wealth > :nth-child(${resource === "souls" ? 1 : 2}) .icon`);
        return {
          "--x": `${x}px`,
          "--y": `${y}px`,
          "--to-x": `${toX}px`,
          "--to-y": `${toY}px`,
          "--at": `${i * 60}ms`,
        } as CSSProperties;
      }),
    );
  }, [loot]);
  return paths.map((path, i) => (
    <span key={i} className="loot" style={path} aria-hidden="true">
      <Icon name={loot[i].resource} size={24} />
    </span>
  ));
}

const SPIN_RINGS: SpinRing[] = [2, 3, 1];
/** Si un anillo no se puede elegir. Rueda trucada solo anuncia el giro, así que no mira las Anclas. */
const isHeld = (view: MatchControls["view"], card: CardId | null, ring: SpinRing): boolean =>
  card && CARDS[card].aim === "ring"
    ? isRepeated(view, card, { ring })
    : card !== "clock" && isAnchored(view, ring);
/** El primer anillo que se puede elegir. */
const looseRing = (view: MatchControls["view"], card: CardId | null): SpinRing =>
  SPIN_RINGS.find((ring) => !isHeld(view, card, ring)) ?? 2;

function Rivals({ game, onAsk }: { game: MatchControls; onAsk: (sheet: Sheet) => void }) {
  const { view, humans, skill, turnOf, online } = game;
  const { ring, spin } = leadingSpin(view);
  const souls = soulsOn(view, { ring, spin });
  return (
    <header className={`rivals${online ? " named" : ""}`}>
      <ul>
        {view.players.map((player) => (
          <li
            key={player.id}
            className={`of-${player.faction}${player.id === turnOf ? " active" : ""}`}
            aria-current={player.id === turnOf ? "true" : undefined}
          >
            <button type="button" aria-haspopup="dialog" onClick={() => onAsk(player.id)}>
              <DemonFace faction={player.faction} />
              <span>
                <b>{FACTION_TEXT[player.faction].name}</b>
                {(online
                  ? seatText(online.seats[player.id])
                  : [humans[player.id] ? "Persona" : "IA"]
                ).map((text) => (
                  <small key={text}>{text}</small>
                ))}
              </span>
              <strong title={`Dominio, de ${RULES.dominionGoal}`}>{player.dominion}</strong>
              <SinTag view={view} id={player.id} choosing={player.id === turnOf} />
              <span className="detail">
                <span title="Almas">
                  <Icon name="souls" size={14} /> {player.souls}
                </span>
                <span title="Azufre">
                  <Icon name="brimstone" size={14} /> {player.brimstone}
                </span>
                <span title="Cartas en mano">
                  <Icon name="cards" size={14} /> {player.hand.length}
                </span>
                <span title="Poderes" className="owned">
                  <Icon name="power" size={14} /> {player.powers.length}
                </span>
                {eliteOf(player).length > 0 && (
                  <span className="known">
                    Mejores:{" "}
                    {eliteOf(player)
                      .map((id) => UNIT_TEXT[id].many)
                      .join(", ")}
                  </span>
                )}
              </span>
            </button>
          </li>
        ))}
      </ul>
      <button type="button" className="wheel" aria-haspopup="dialog" onClick={() => onAsk("wheel")}>
        <Icon name="spin" size={26} flip={spin < 0} />
        <span>
          <b>
            Ronda {view.round} de {RULES.maxRounds}
            {humans.includes(false) && `. IA en ${SKILL_TEXT[skill].name.toLowerCase()}`}
          </b>
          <small>
            {isWheelHeld(view)
              ? `El ${RING_TEXT[ring]} está anclado y no girará al acabar.`
              : `Al acabar gira el ${RING_TEXT[ring]}, ${sideText(spin)}${souls > 0 ? `, con ${resourceText("souls", souls)}` : ""}.`}{" "}
            Meta: {RULES.dominionGoal} de Dominio.
          </small>
        </span>
        <Icon name="unknown" size={18} />
      </button>
    </header>
  );
}

const CardTitle = ({ card }: { card: CardId }) => (
  <h2 className="with-art">
    <Engraving of={card} /> {CARD_TEXT[card].name}
  </h2>
);

function IntentPanel({
  view,
  intent,
  onChange,
  onCancel,
  onConfirm,
}: {
  view: MatchControls["view"];
  intent: Intent;
  onChange: (intent: Intent) => void;
  onCancel: () => void;
  onConfirm: (action: Action, keep?: number | null) => void;
}) {
  if (intent.type === "none") return null;
  if (intent.type === "bid") {
    const { face } = intent;
    return (
      <BidPanel
        view={view}
        face={face}
        onChange={(next) => onChange({ type: "bid", face: next })}
        onBid={() => {
          onConfirm({ type: "bid", ...face, souls: 1 });
          onChange(intent);
        }}
        onClose={onCancel}
      />
    );
  }
  if (intent.type === "pick") {
    const { card, first } = intent;
    const hint = AIM_TEXT[card]?.[first === null ? 0 : 1];
    return (
      <section className="panel">
        <CardTitle card={card} />
        <p>{hint}</p>
        <button type="button" onClick={onCancel}>
          Cancelar
        </button>
      </section>
    );
  }
  if (intent.type === "attack") {
    const { action } = intent;
    const target = view.sectors[action.to];
    const odds = oddsOf(view, action.to, action.units);
    const garrison = countUnits(target.units) > 0;
    return (
      <section className="panel">
        <h2>
          {odds !== null ? `Atacar ${toPlayer(view, target.owner)}` : "Entrar en lo desconocido"}
        </h2>
        {odds !== null ? (
          <p>
            {sectorName(view, target)}. Llevas {unitsText(action.units)}
            {garrison && ` contra ${unitsText(target.units)}`}. {wallsText(view, target)} Con
            tácticas al azar ganarías el <b>{percent(odds)}</b> de las veces.
            {garrison &&
              ` Tienes ${RULES.battleRounds} rondas para acabar con todos los defensores.`}
          </p>
        ) : (
          <p>
            El sector está oculto en el {RING_TEXT[target.ring]}.{" "}
            {target.ring === 3
              ? "Ahí no hay guardianes: es tuyo al entrar."
              : "Tiene un guardián, y la batalla empieza al entrar."}
          </p>
        )}
        <div className="row">
          <button type="button" className="primary" onClick={() => onConfirm(action, action.to)}>
            {odds !== null ? "Atacar" : "Entrar"}
          </button>
          <button type="button" onClick={onCancel}>
            Cancelar
          </button>
        </div>
      </section>
    );
  }

  if (intent.type === "mission") {
    const { card } = intent;
    return (
      <section className="panel">
        <CardTitle card={card} />
        <p>{AIM_TEXT[card]?.[0]}</p>
        <div className="choices">
          {view.missions.map((mission) => (
            <button
              key={mission}
              type="button"
              onClick={() => onConfirm({ type: "card", card, target: { mission } })}
            >
              <span>
                <b>{MISSION_TEXT[mission].name}</b>
                <small>{MISSION_TEXT[mission].goal}</small>
              </span>
            </button>
          ))}
        </div>
        <button type="button" onClick={onCancel}>
          Cancelar
        </button>
      </section>
    );
  }
  if (intent.type === "ring") {
    const { card, ring } = intent;
    return (
      <section className="panel">
        <CardTitle card={card} />
        <p>{AIM_TEXT[card]?.[0]}</p>
        <RingChoice
          ring={ring}
          held={(id) => isHeld(view, card, id)}
          heldText={card === "eclipse" ? "eclipsado" : "anclado"}
          onChange={(id) => onChange({ ...intent, ring: id })}
        />
        <div className="row">
          <button
            type="button"
            className="primary"
            onClick={() => onConfirm({ type: "card", card, target: { ring } })}
          >
            {card === "anchor" ? "Anclar" : "Eclipsar"}
          </button>
          <button type="button" onClick={onCancel}>
            Cancelar
          </button>
        </div>
      </section>
    );
  }

  const { card, ring, steps } = intent;
  const limit = spinLimit(card);
  const everyRing = card !== null && CARDS[card].aim === "sense";
  const options = Array.from({ length: limit * 2 + 1 }, (_, i) => i - limit).filter(Boolean);
  const action: Action = card
    ? { type: "card", card, target: { ring, steps } }
    : { type: "twist", ring, spin: steps > 0 ? 1 : -1 };
  const problem = whyNot(view, action);
  return (
    <section className="panel">
      {card ? <CardTitle card={card} /> : <h2>Girar un anillo</h2>}
      <p>
        {card === "clock"
          ? "La rueda anunciará lo que elijas, y girará si ningún otro giro le gana con almas. El tablero enseña cómo quedaría."
          : everyRing
            ? "Elige hacia dónde giran el interior y el exterior. El medio va al contrario."
            : "El tablero enseña cómo quedaría."}
      </p>
      {!everyRing && (
        <RingChoice
          ring={ring}
          held={(id) => isHeld(view, card, id)}
          heldText="anclado"
          onChange={(id) => onChange({ ...intent, ring: id })}
        />
      )}
      <div className="segments">
        {options.map((value) => (
          <button
            key={value}
            type="button"
            aria-label={spinText(value)}
            aria-pressed={value === steps}
            onClick={() => onChange({ ...intent, steps: value })}
          >
            <Icon name="spin" size={18} flip={value < 0} /> {Math.abs(value)}
          </button>
        ))}
      </div>
      <Why>{problem}</Why>
      <div className="row">
        <button
          type="button"
          className="primary"
          disabled={problem !== null}
          onClick={() => onConfirm(action)}
        >
          {card === "clock" ? "Trucar la rueda" : "Girar"}
        </button>
        <button type="button" onClick={onCancel}>
          Cancelar
        </button>
      </div>
    </section>
  );
}
