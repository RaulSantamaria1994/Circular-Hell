import { type Action, type GameView, RULES, TECH_BRANCHES, whyNot } from "../engine/index.ts";
import { Icon } from "./icons.tsx";
import { LEVEL_TEXT, TECH_TEXT, techUnlock } from "./text.ts";

/** Tecnologías por rama. */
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
                const { name, detail } = techUnlock(branch, step);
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
    </section>
  );
}
