import { useMemo, useState } from "react";
import {
  type Action,
  type CardId,
  countUnits,
  EFFECTS,
  harvestOf,
  noUnits,
  type PlayerId,
  RULES,
  ranking,
  type SpinRing,
  type Units,
  whyNot,
} from "../engine/index.ts";
import { BattleChoice, BattleReport } from "./BattleDialogs.tsx";
import { Board } from "./Board.tsx";
import { Dialog } from "./Dialog.tsx";
import { Hand } from "./Hand.tsx";
import { Icon } from "./icons.tsx";
import { cardLabels, clashOf, type Intent, marchLabels, percent } from "./plan.ts";
import { SectorPanel } from "./SectorPanel.tsx";
import type { Match } from "./storage.ts";
import {
  CARD_TEXT,
  eventText,
  FACTION_TEXT,
  playerName,
  RING_TEXT,
  sectorName,
  spinText,
  toPlayer,
} from "./text.ts";
import { type Pace, useMatch } from "./useMatch.ts";

const NONE: Intent = { type: "none" };

export function Game({
  match,
  onExit,
  onRules,
}: {
  match: Match;
  onExit: () => void;
  onRules: () => void;
}) {
  const [pace, setPace] = useState<Pace>("normal");
  const game = useMatch(match, pace);
  const { view, myTurn, turnOf, handoff, battle, over } = game;
  const [selected, setSelected] = useState<number | null>(null);
  const [marching, setMarching] = useState<Units>(noUnits);
  const [intent, setIntent] = useState<Intent>(NONE);
  const [chronicle, setChronicle] = useState(false);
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
    if (!myTurn || view.battle) return new Map<number, string>();
    if (intent.type === "pick") return cardLabels(view, intent.card, intent.first);
    if (intent.type === "attack")
      return new Map([[intent.action.to, marchLabel(view, intent.action)]]);
    if (intent.type === "none" && selected !== null && countUnits(marching) > 0)
      return marchLabels(view, selected, marching);
    return new Map<number, string>();
  }, [view, myTurn, intent, selected, marching]);

  const pick = (id: number) => {
    if (intent.type === "pick") {
      if (!targets.has(id)) return;
      const { card, first } = intent;
      if (card === "quake") send({ type: "card", card, target: { sector: id } });
      else if (first === null) setIntent({ ...intent, first: id });
      else send({ type: "card", card, target: { sector: first, sector2: id } });
      return;
    }
    if (intent.type === "none" && selected !== null && targets.has(id)) {
      const action = { type: "march", from: selected, to: id, units: marching } as const;
      if (clashOf(view, id, marching) || !view.sectors[id].revealed)
        setIntent({ type: "attack", action });
      else send(action, id);
      return;
    }
    select(id === selected ? null : id);
  };

  const play = (card: CardId) => {
    setSelected(null);
    if (card === "gear" || card === "vortex") setIntent({ type: "spin", card, ring: 2, steps: 1 });
    else if (card === "quake" || card === "fault" || card === "rift")
      setIntent({ type: "pick", card, first: null });
    else send({ type: "card", card });
  };

  const lines = view.events
    .map((event) => ({ id: event.id, text: eventText(view, event) }))
    .filter((line) => line.text !== null);
  const status = over
    ? "La partida ha terminado."
    : (game.error ?? (myTurn && lines.length === 0 ? "Tu turno." : lines.at(-1)?.text));
  const income = harvestOf(view, view.viewer);

  return (
    <main className={`game of-${me.faction}`}>
      <Rivals game={game} />

      <div className="stage">
        <Board
          view={view}
          selected={intent.type === "pick" ? intent.first : selected}
          targets={targets}
          preview={intent.type === "spin" ? intent : null}
          onPick={pick}
        />
        <p className="status" aria-live="polite">
          {status}
        </p>
      </div>

      <aside className="desk">
        <div className="purse">
          <span title="Almas">
            <Icon name="souls" size={22} /> <b>{me.souls}</b> <small>+{income.souls}</small>
          </span>
          <span title="Azufre">
            <Icon name="brimstone" size={22} /> <b>{me.brimstone}</b>{" "}
            <small>+{income.brimstone}</small>
          </span>
          <span className="pips" role="img" aria-label={`Acciones: ${view.actionsLeft}`}>
            {myTurn &&
              Array.from({ length: Math.max(RULES.actionsPerTurn, view.actionsLeft) }, (_, i) => (
                <i key={i} className={i < view.actionsLeft ? "full" : ""} />
              ))}
          </span>
          <button
            type="button"
            className="primary"
            disabled={!myTurn || view.battle !== null}
            onClick={() => send({ type: "endTurn" })}
          >
            {myTurn ? "Acabar turno" : `Juega ${playerName(view, turnOf)}`}
          </button>
        </div>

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
        {intent.type === "none" && !sector && (
          <>
            {myTurn && (
              <div className="orders">
                <button
                  type="button"
                  disabled={
                    whyNot(view, { type: "offering" }) !== null || me.hand.length >= RULES.handLimit
                  }
                  onClick={() => send({ type: "offering" })}
                >
                  <Icon name="cards" /> Ofrenda: roba {RULES.offeringCards}
                </button>
                {me.faction === "leviatan" && (
                  <button
                    type="button"
                    disabled={whyNot(view, { type: "twist", ring: 1, spin: 1 }) !== null}
                    onClick={() => setIntent({ type: "spin", card: null, ring: 2, steps: 1 })}
                  >
                    <Icon name="spin" /> Girar un anillo gratis
                  </button>
                )}
                <p>Toca un sector tuyo para marchar, invocar o construir.</p>
              </div>
            )}
            <Hand
              view={view}
              myTurn={myTurn}
              onPlay={play}
              onBurn={(card, gain) => send({ type: "burn", card, gain })}
            />
          </>
        )}
        <nav className="tools">
          <button type="button" className="quiet" onClick={() => setChronicle(true)}>
            Crónica
          </button>
          <button type="button" className="quiet" onClick={onRules}>
            Reglas
          </button>
          <button
            type="button"
            className="quiet"
            aria-pressed={pace === "fast"}
            onClick={() => setPace(pace === "fast" ? "normal" : "fast")}
          >
            IA rápida
          </button>
          <button type="button" className="quiet" onClick={onExit}>
            Salir
          </button>
        </nav>
      </aside>

      {battle && !over && <BattleReport view={view} battle={battle} onClose={game.closeBattle} />}
      {!battle && handoff === null && view.battle && myTurn && (
        <BattleChoice view={view} onChoose={(card) => send({ type: "battleCard", card })} />
      )}
      {handoff !== null && (
        <Dialog
          title={`Pasa el dispositivo a ${playerName(view, handoff)}`}
          className={`handoff of-${view.players[handoff].faction}`}
        >
          <Icon name={view.players[handoff].faction} size={120} />
          <p>
            {view.battle ? "Te atacan: decide si juegas una carta." : `Ronda ${view.round}.`} Nadie
            más debería mirar.
          </p>
          <button
            type="button"
            className="primary"
            onClick={() => {
              select(null);
              game.takeDevice();
            }}
          >
            Soy {playerName(view, handoff)}
          </button>
        </Dialog>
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
      {over && <Ending game={game} onExit={onExit} />}
    </main>
  );
}

const marchLabel = (
  view: Parameters<typeof clashOf>[0],
  { to, units }: { to: number; units: Units },
) => {
  const clash = clashOf(view, to, units);
  return clash ? percent(clash.win) : "";
};

function Rivals({ game }: { game: ReturnType<typeof useMatch> }) {
  const { view, humans, turnOf } = game;
  return (
    <header className="rivals">
      <ul>
        {view.players.map((player) => (
          <li
            key={player.id}
            className={`of-${player.faction}${player.id === turnOf ? " active" : ""}`}
            aria-current={player.id === turnOf ? "true" : undefined}
          >
            <Icon name={player.faction} size={26} />
            <span>
              <b>{FACTION_TEXT[player.faction].name}</b>
              <small>{humans[player.id] ? "Persona" : "IA"}</small>
            </span>
            <strong title={`Dominio, de ${RULES.dominionGoal}`}>{player.dominion}</strong>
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
              {player.upgrades.length > 0 && (
                <span className="upgrades">
                  {player.upgrades.map((id) => CARD_TEXT[id].name).join(", ")}
                </span>
              )}
            </span>
          </li>
        ))}
      </ul>
      <p className="wheel">
        <Icon name="spin" size={26} flip={view.wheel.spin < 0} />
        <span>
          <b>
            Ronda {view.round} de {RULES.maxRounds}
          </b>
          <small>
            Al acabar gira el {RING_TEXT[view.wheel.ring]}, {spinText(view.wheel.spin)}. Meta:{" "}
            {RULES.dominionGoal} de Dominio.
          </small>
        </span>
      </p>
    </header>
  );
}

function IntentPanel({
  view,
  intent,
  onChange,
  onCancel,
  onConfirm,
}: {
  view: ReturnType<typeof useMatch>["view"];
  intent: Intent;
  onChange: (intent: Intent) => void;
  onCancel: () => void;
  onConfirm: (action: Action, keep?: number | null) => void;
}) {
  if (intent.type === "none") return null;
  if (intent.type === "pick") {
    const { card, first } = intent;
    const hint = {
      quake: "Toca el edificio que quieres destruir.",
      fault:
        first === null ? "Toca el primer sector." : "Toca el sector con el que cambia de sitio.",
      rift: first === null ? "Toca el ejército que viaja." : "Toca su destino en el mismo anillo.",
    }[card];
    return (
      <section className="panel">
        <h2>{CARD_TEXT[card].name}</h2>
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
    const clash = clashOf(view, action.to, action.units);
    return (
      <section className="panel">
        <h2>{clash ? `Atacar ${toPlayer(view, target.owner)}` : "Entrar en lo desconocido"}</h2>
        {clash ? (
          <p>
            {sectorName(view, target)}. Partes con <b>{clash.attack}</b> contra{" "}
            <b>{clash.defense}</b>, y cada bando suma un dado. Ganas el <b>{percent(clash.win)}</b>{" "}
            de las veces, sin contar cartas.
            {clash.pyrrhic > 0 &&
              countUnits(action.units) > 1 &&
              ` En el ${percent(clash.pyrrhic)} ganas por poco y pierdes una tropa.`}
          </p>
        ) : (
          <p>
            El sector está oculto en el {RING_TEXT[target.ring]}. Puede haber un guardián; si lo
            hay, la batalla empieza al entrar.
          </p>
        )}
        <div className="row">
          <button type="button" className="primary" onClick={() => onConfirm(action, action.to)}>
            {clash ? "Atacar" : "Entrar"}
          </button>
          <button type="button" onClick={onCancel}>
            Cancelar
          </button>
        </div>
      </section>
    );
  }

  const { card, ring, steps } = intent;
  const limit = card === "vortex" ? EFFECTS.vortexSteps : 1;
  const options = Array.from({ length: limit * 2 + 1 }, (_, i) => i - limit).filter(Boolean);
  const action: Action = card
    ? { type: "card", card, target: { ring, steps } }
    : { type: "twist", ring, spin: steps > 0 ? 1 : -1 };
  return (
    <section className="panel">
      <h2>{card ? CARD_TEXT[card].name : "Girar un anillo"}</h2>
      <p>El tablero enseña cómo quedaría.</p>
      <div className="segments">
        {([1, 2, 3] as SpinRing[]).map((id) => (
          <button
            key={id}
            type="button"
            aria-pressed={id === ring}
            onClick={() => onChange({ ...intent, ring: id })}
          >
            {RING_TEXT[id].replace("anillo ", "")}
          </button>
        ))}
      </div>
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
      <div className="row">
        <button type="button" className="primary" onClick={() => onConfirm(action)}>
          Girar
        </button>
        <button type="button" onClick={onCancel}>
          Cancelar
        </button>
      </div>
    </section>
  );
}

function Ending({ game, onExit }: { game: ReturnType<typeof useMatch>; onExit: () => void }) {
  const { view } = game;
  const order = ranking(view);
  const winner = view.players[order[0]];
  const land = (id: PlayerId) => view.sectors.filter((s) => s.owner === id).length;
  return (
    <Dialog
      title={`${FACTION_TEXT[winner.faction].name} gobierna el infierno`}
      className={`handoff of-${winner.faction}`}
    >
      <Icon name={winner.faction} size={120} />
      <ol className="podium">
        {order.map((id) => (
          <li key={id} className={`of-${view.players[id].faction}`}>
            <Icon name={view.players[id].faction} size={24} />
            <b>{playerName(view, id)}</b>
            <span>{land(id) === 1 ? "1 sector" : `${land(id)} sectores`}</span>
            <strong>{view.players[id].dominion}</strong>
          </li>
        ))}
      </ol>
      <button type="button" className="primary" onClick={onExit}>
        Volver al inicio
      </button>
    </Dialog>
  );
}
