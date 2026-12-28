import {
  type Action,
  type GameView,
  RULES,
  TECH_BRANCHES,
  UNIT_TYPES,
  UNITS,
  whyNot,
} from "../engine/index.ts";
import { Icon, unitIcon } from "./icons.tsx";
import { LEVEL_TEXT, TECH_TEXT, techUnlock, UNIT_TEXT } from "./text.ts";

/** Tecnologías por rama y mejora de tropas. */
export function Research({
  view,
  myTurn,
  onAction,
}: {
  view: GameView;
  myTurn: boolean;
  onAction: (action: Action) => void;
}) {
  const player = view.players[view.viewer];
  const trainable = UNIT_TYPES.filter(
    (unit) => UNITS[unit].training !== null && !player.elite.includes(unit),
  );
  return (
    <section className="research" aria-label="Tecnología">
      <p>Investigar gasta una acción y azufre. Cada rama se investiga en orden.</p>
      {TECH_BRANCHES.map((branch) => {
        const level = player.tech[branch];
        const problem = whyNot(view, { type: "research", branch });
        return (
          <section key={branch} className="branch">
            <h3>{TECH_TEXT[branch].name}</h3>
            <ol>
              {([1, 2, 3] as const).map((step) => {
                const { name, detail } = techUnlock(branch, step, player.faction);
                const state = step <= level ? "done" : step === level + 1 ? "next" : "";
                return (
                  <li key={step} className={state}>
                    <i>{LEVEL_TEXT[step]}</i>
                    <span>
                      <b>{name}</b>
                      <small>{detail}</small>
                    </span>
                  </li>
                );
              })}
            </ol>
            {level < 3 && (
              <button
                type="button"
                disabled={!myTurn || problem !== null}
                title={problem ?? undefined}
                onClick={() => onAction({ type: "research", branch })}
              >
                Investigar {TECH_TEXT[branch].name} {LEVEL_TEXT[level + 1]}{" "}
                <span className="cost">
                  {RULES.techCost[level]} <Icon name="brimstone" size={16} />
                </span>
              </button>
            )}
          </section>
        );
      })}
      {trainable.length > 0 && (
        <>
          <h3>Tropas de nivel II</h3>
          <p>Gasta una acción y dura toda la partida.</p>
          <div className="choices">
            {trainable.map((unit) => {
              const problem = whyNot(view, { type: "train", unit });
              return (
                <button
                  key={unit}
                  type="button"
                  disabled={!myTurn || problem !== null}
                  title={problem ?? undefined}
                  onClick={() => onAction({ type: "train", unit })}
                >
                  <Icon name={unitIcon(unit, player.faction)} size={26} />
                  <span>
                    <b>{UNIT_TEXT[unit].name}, nivel II</b>
                    <small>{UNIT_TEXT[unit].elite}</small>
                  </span>
                  <strong className="cost">
                    {UNITS[unit].training} <Icon name="brimstone" size={16} />
                  </strong>
                </button>
              );
            })}
          </div>
        </>
      )}
    </section>
  );
}
