import type { ReactNode } from "react";
import {
  alliesOf,
  type BattleCardId,
  type BattleSide,
  baseStrength,
  battleOdds,
  CARDS,
  countUnits,
  type GameEvent,
  type GameView,
  isBattleCard,
  whyNot,
} from "../engine/index.ts";
import { Dialog } from "./Dialog.tsx";
import { Die, Icon } from "./icons.tsx";
import { percent } from "./plan.ts";
import {
  CARD_TEXT,
  LOST_TEXT,
  playerName,
  plural,
  resourceText,
  sectorName,
  toPlayer,
  unitsText,
} from "./text.ts";

/** Elección de carta de un bando antes de tirar los dados. */
export function BattleChoice({
  view,
  clock,
  lost = false,
  onChoose,
}: {
  view: GameView;
  clock?: ReactNode;
  /** Sin conexión, la carta no llegaría al servidor. */
  lost?: boolean;
  onChoose: (card: BattleCardId | null) => void;
}) {
  const { battle, viewer } = view;
  if (!battle) return null;
  const target = view.sectors[battle.to];
  const attacking = battle.attacker === viewer;
  const attack = baseStrength(view, "attack", battle.attacker, battle.units, target);
  const defense = baseStrength(view, "defense", battle.defender, target.units, target);
  const armies = {
    attack: battle.units,
    defense: target.units,
    allies: alliesOf(view, target),
  };
  const chance = (card: BattleCardId | null) =>
    attacking
      ? battleOdds(attack, defense, card, null, armies).win
      : 1 - battleOdds(attack, defense, null, card, armies).win;
  const cards = [...new Set(view.players[viewer].hand.filter(isBattleCard))];

  return (
    <Dialog
      title={
        attacking
          ? `Atacas ${toPlayer(view, battle.defender)}`
          : `${playerName(view, battle.attacker)} te ataca`
      }
      className="battle"
    >
      <p>
        {sectorName(view, target)}. Partes con <b>{attacking ? attack : defense}</b> contra{" "}
        <b>{attacking ? defense : attack}</b>, y cada bando suma un dado.
        {battle.defender !== null && " El rival elige su carta sin ver la tuya."}
      </p>
      {clock && <p>Te quedan {clock}</p>}
      {lost && <p role="alert">{LOST_TEXT}</p>}
      <div className="choices">
        <button type="button" disabled={lost} onClick={() => onChoose(null)}>
          <span>
            <b>Sin carta</b>
          </span>
          <strong>{percent(chance(null))}</strong>
        </button>
        {cards.map((card) => (
          <button
            key={card}
            type="button"
            disabled={lost || whyNot(view, { type: "battleCard", card }) !== null}
            onClick={() => onChoose(card)}
          >
            <span>
              <b>{CARD_TEXT[card].name}</b>
              <small>
                {CARD_TEXT[card].effect} Cuesta {resourceText("souls", CARDS[card].cost)}.
              </small>
            </span>
            <strong>{percent(chance(card))}</strong>
          </button>
        ))}
      </div>
    </Dialog>
  );
}

function Side({
  view,
  side,
  stance,
  silenced,
}: {
  view: GameView;
  side: BattleSide;
  stance: string;
  silenced: boolean;
}) {
  const faction = side.player === null ? null : view.players[side.player].faction;
  const bonus = side.total - side.base - side.die;
  return (
    <section className={`side ${faction ? `of-${faction}` : ""}`}>
      <h3>
        <Icon name={faction ?? "guardian"} size={22} />{" "}
        {side.player === null ? "Guardián" : playerName(view, side.player)}
      </h3>
      <p>{stance}</p>
      <div className="dice">
        {side.dice.map((value, i) => (
          <Die key={i} value={value} muted={value !== side.die || side.dice.indexOf(value) !== i} />
        ))}
      </div>
      <output>{side.total}</output>
      <p>
        {side.base} de fuerza
        {bonus > 0 ? `, ${side.die} del dado y ${bonus} de la carta` : ` y ${side.die} del dado`}
      </p>
      {side.card && (
        <p className="played">
          {CARD_TEXT[side.card].name}
          {silenced && ", anulada"}
        </p>
      )}
      <p>
        {countUnits(side.losses) > 0 ? `Muere: ${unitsText(side.losses, faction)}` : "Sin bajas"}
      </p>
    </section>
  );
}

export function BattleReport({
  view,
  battle,
  onClose,
}: {
  view: GameView;
  battle: Extract<GameEvent, { type: "battle" }>;
  onClose: () => void;
}) {
  const { attack, defense, attackerWins, retreat, spoils, cards } = battle;
  const winner = attackerWins ? attack : defense;
  return (
    <Dialog
      title={`Gana ${playerName(view, winner.player)}`}
      onClose={onClose}
      className="battle report"
    >
      <div className="sides">
        <Side view={view} side={attack} stance="Ataca" silenced={defense.card === "silence"} />
        <Side view={view} side={defense} stance="Defiende" silenced={attack.card === "silence"} />
      </div>
      <p>
        {attack.total === defense.total && "Empate: gana quien defiende. "}
        {spoils > 0 &&
          `${playerName(view, winner.player)} se lleva ${resourceText("souls", spoils)}. `}
        {cards > 0 &&
          `${playerName(view, winner.player)} roba ${plural(cards, "carta", "cartas")} por su Coliseo. `}
        {retreat !== null && `${playerName(view, defense.player)} se retira a un sector vecino.`}
      </p>
      {/* biome-ignore lint/a11y/noAutofocus: es la única acción del diálogo. */}
      <button type="button" className="primary" onClick={onClose} autoFocus>
        Seguir
      </button>
    </Dialog>
  );
}
