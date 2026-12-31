import {
  type Action,
  type GameView,
  POWER_IDS,
  powerPrice,
  RULES,
  whyNot,
} from "../engine/index.ts";
import { Engraving } from "./art.tsx";
import { Why } from "./HelpPanel.tsx";
import { Icon } from "./icons.tsx";
import { Free } from "./Sins.tsx";
import { listText, POWER_TEXT, playerName, plural, resourceText } from "./text.ts";

/** La mesa de poderes, los tuyos y los que se han llevado los rivales. */
export function Powers({
  view,
  myTurn,
  onAction,
}: {
  view: GameView;
  myTurn: boolean;
  onAction: (action: Action) => void;
}) {
  const player = view.players[view.viewer];
  const price = powerPrice(player);
  // Todos los de la mesa cuestan lo mismo: si uno no se puede comprar, ninguno.
  const problem =
    view.table.length === 0
      ? null
      : myTurn
        ? whyNot(view, { type: "power", power: view.table[0] })
        : "Podrás comprar en tu turno.";
  const taken = view.players.filter(({ id, powers }) => id !== view.viewer && powers.length > 0);
  const left = POWER_IDS.length - view.table.length - view.players.flatMap((p) => p.powers).length;
  return (
    <section className="powers" aria-label="Poderes">
      {player.powers.length > 0 && (
        <>
          <h3>Tuyos</h3>
          <ul>
            {player.powers.map((id) => (
              <li key={id} className="mine">
                <Engraving of={id} />
                <span>
                  {" "}
                  <b>{POWER_TEXT[id].name}</b>
                  <small>{POWER_TEXT[id].effect}</small>
                </span>
              </li>
            ))}
          </ul>
        </>
      )}
      <h3>En la mesa</h3>
      {view.table.length > 0 ? (
        <p>
          Comprar uno gasta una acción. El próximo te cuesta {resourceText("brimstone", price)}, y
          cada uno sube el precio en {RULES.powerStep}. Solo hay una copia de cada poder.
        </p>
      ) : (
        <p>Ya no quedan poderes.</p>
      )}
      {myTurn && view.table.length > 0 && (
        <Free view={view} action={{ type: "power", power: view.table[0] }} />
      )}
      <Why>{problem}</Why>
      <div className="choices">
        {view.table.map((power) => (
          <button
            key={power}
            type="button"
            disabled={problem !== null}
            onClick={() => onAction({ type: "power", power })}
          >
            <Engraving of={power} />
            <span>
              <b>{POWER_TEXT[power].name}</b>
              <small>{POWER_TEXT[power].effect}</small>
            </span>
            <strong className="cost">
              {price} <Icon name="brimstone" size={16} />
            </strong>
          </button>
        ))}
      </div>
      {left > 0 && (
        <p>
          {left > 1 ? "Quedan" : "Queda"} {plural(left, "poder", "poderes")} por salir. Al acabar
          cada turno, la mesa se repone hasta {RULES.tablePowers}.
        </p>
      )}
      {taken.length > 0 && (
        <>
          <h3>De los rivales</h3>
          <ul>
            {taken.map(({ id, faction, powers }) => (
              <li key={id} className={`of-${faction}`}>
                <b>
                  <Icon name={faction} size={18} /> {playerName(view, id)}
                </b>
                <small>
                  {listText(
                    powers.map((power) => POWER_TEXT[power].name),
                    "y",
                  )}
                  .
                </small>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
