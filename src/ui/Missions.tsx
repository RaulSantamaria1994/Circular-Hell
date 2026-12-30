import {
  type Action,
  claimLimit,
  type GameView,
  MISSIONS,
  type MissionId,
  missionDone,
  missionProgress,
  RULES,
  whyNot,
} from "../engine/index.ts";
import { Why } from "./HelpPanel.tsx";
import { Icon } from "./icons.tsx";
import { MISSION_TEXT } from "./text.ts";

const secretsOf = (view: GameView) =>
  view.players[view.viewer].missions.filter((id): id is MissionId => id !== null);

/** Misiones que la persona puede cumplir ahora mismo. */
export const claimable = (view: GameView) =>
  [...view.missions, ...secretsOf(view)].filter(
    (mission) => whyNot(view, { type: "claim", mission }) === null,
  );

/** Aviso, siempre a la vista, de las misiones listas para cumplir. */
export function ReadyMissions({
  view,
  onAction,
}: {
  view: GameView;
  onAction: (action: Action) => void;
}) {
  const ready = claimable(view);
  if (ready.length === 0) return null;
  const left = claimLimit(view, view.viewer) - view.claims;
  return (
    <section className="ready" aria-label="Misiones listas">
      {ready.length > left && (
        <p>
          {left === 1 ? "Puedes cumplir una este turno:" : `Puedes cumplir ${left} este turno:`}
        </p>
      )}
      {ready.map((mission) => (
        <button key={mission} type="button" onClick={() => onAction({ type: "claim", mission })}>
          <span>Cumplir {MISSION_TEXT[mission].name}</span>
          <strong>
            +{MISSIONS[mission].dominion} <Icon name="dominion" size={18} />
          </strong>
        </button>
      ))}
    </section>
  );
}

export function Missions({
  view,
  myTurn,
  onAction,
}: {
  view: GameView;
  myTurn: boolean;
  onAction: (action: Action) => void;
}) {
  const secrets = secretsOf(view);
  const spent = view.claims >= claimLimit(view, view.viewer);
  return (
    <section className="missions" aria-label="Misiones">
      {myTurn && spent && (
        <p className="spent">
          Ya has cumplido las misiones de este turno. Podrás cumplir más en el siguiente.
        </p>
      )}
      <h3>Públicas</h3>
      <p>La cumple quien llega antes.</p>
      <ul>
        {view.missions.map((mission) => (
          <MissionRow key={mission} view={view} mission={mission} />
        ))}
      </ul>
      <h3>Secretas</h3>
      <p>
        {secrets.length === 0
          ? "Repones las que faltan en tu próxima cosecha."
          : "Solo las ves tú. Cambiar una gasta una acción."}
      </p>
      {myTurn && secrets.length > 0 && (
        <Why>{whyNot(view, { type: "swap", mission: secrets[0] })}</Why>
      )}
      <ul>
        {secrets.map((mission) => (
          <MissionRow key={mission} view={view} mission={mission}>
            {myTurn && (
              <button
                type="button"
                aria-label={`Cambiar ${MISSION_TEXT[mission].name} por otra misión`}
                disabled={whyNot(view, { type: "swap", mission }) !== null}
                onClick={() => onAction({ type: "swap", mission })}
              >
                Cambiar
              </button>
            )}
          </MissionRow>
        ))}
      </ul>
      <p>
        Gana quien tenga más Dominio cuando alguien llegue a {RULES.dominionGoal} y acabe la ronda.
      </p>
    </section>
  );
}

function MissionRow({
  view,
  mission,
  children,
}: {
  view: GameView;
  mission: MissionId;
  children?: React.ReactNode;
}) {
  const { dominion, target } = MISSIONS[mission];
  const { name, goal } = MISSION_TEXT[mission];
  const done = missionDone(view, view.viewer, mission);
  const progress = Math.min(target, missionProgress(view, view.viewer, mission));
  return (
    <li className={done ? "done" : undefined}>
      <strong title={`Da ${dominion} Dominio`}>
        {dominion} <Icon name="dominion" size={18} />
      </strong>
      <span>
        <b>{name}</b>
        <small>{goal}</small>
      </span>
      <output aria-label={`Llevas ${progress} de ${target}`}>
        {progress}/{target}
      </output>
      {children}
    </li>
  );
}
