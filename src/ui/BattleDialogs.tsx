import { type BattleSide, countUnits, type GameEvent, type GameView } from "../engine/index.ts";
import { Dialog } from "./Dialog.tsx";
import { Die, type DieMark, Icon } from "./icons.tsx";
import { playerName, plural, resourceText, unitsText } from "./text.ts";

function Side({ view, side, mark }: { view: GameView; side: BattleSide; mark: DieMark }) {
  const faction = side.player === null ? null : view.players[side.player].faction;
  return (
    <section className={`side ${faction ? `of-${faction}` : ""}`}>
      <h3>
        <Icon name={faction ?? "guardian"} size={22} />{" "}
        {side.player === null ? "Guardián" : playerName(view, side.player)}
      </h3>
      <p>{mark === "trident" ? "Ataca" : "Defiende"}</p>
      <Die value={side.die} mark={mark} />
      <output>{side.total}</output>
      <p>
        {side.base} de fuerza y {side.die} del dado
      </p>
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
        <Side view={view} side={attack} mark="trident" />
        <Side view={view} side={defense} mark="shield" />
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
