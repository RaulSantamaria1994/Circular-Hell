import type { ReactNode } from "react";
import {
  type Action,
  boonFor,
  type GameView,
  type PlayerId,
  powerFor,
  RULES,
  SIN_IDS,
  SINS,
  type SinId,
  sinOf,
  whyNot,
} from "../engine/index.ts";
import { Engraving } from "./art.tsx";
import { Dialog } from "./Dialog.tsx";
import { Why } from "./HelpPanel.tsx";
import { lower, sharedReason } from "./help.ts";
import { Icon } from "./icons.tsx";
import { listText, POWER_TEXT, playerName, resourceText, SIN_TEXT } from "./text.ts";

/** La elección del principio de la ronda. Es pública: no hay nada que tapar a los demás. */
export function SinChoice({
  view,
  chooser,
  clock,
  tip,
  onPick,
  onLook,
}: {
  view: GameView;
  chooser: PlayerId;
  clock?: ReactNode;
  /** Lo que dice la guía de la primera partida. */
  tip?: string;
  onPick: (sin: SinId) => void;
  /** Deja la elección para luego y enseña el tablero. */
  onLook: () => void;
}) {
  return (
    <Dialog
      title={`${playerName(view, chooser)}, elige pecado`}
      className={`picking of-${view.players[chooser].faction}`}
      onClose={onLook}
    >
      {tip ? (
        <p className="tip">{tip}</p>
      ) : (
        <p>
          Hace efecto en tu turno. Los rivales podrán usarlo si te pagan{" "}
          {resourceText("souls", RULES.sinPrice)}.
        </p>
      )}
      <div className="choices">
        {SIN_IDS.map((sin) => {
          const { by, souls } = view.sins[sin];
          const { name, effect } = SIN_TEXT[sin];
          return (
            <button
              key={sin}
              type="button"
              className={by === null ? undefined : `of-${view.players[by].faction}`}
              disabled={by !== null}
              onClick={() => onPick(sin)}
            >
              <Engraving of={sin} />
              <span>
                <b>
                  <Icon name={sin} size={18} /> {name}
                </b>
                <small>{by === null ? effect : `Lo tiene ${playerName(view, by)}.`}</small>
              </span>
              {by !== null && <Icon name={view.players[by].faction} size={26} />}
              {souls > 0 && (
                <strong className="cost">
                  <span className="sr">Ganas </span>+{souls} <Icon name="souls" size={16} />
                </strong>
              )}
            </button>
          );
        })}
      </div>
      <button type="button" className="sticky" onClick={onLook}>
        Ver antes el tablero {clock}
      </button>
    </Dialog>
  );
}

/** Pecados que esperan a que se haga algo para notarse. */
const isPending = (sin: SinId) => Boolean(SINS[sin].frees || SINS[sin].claims);

/** Los pecados en tu turno: lo que te queda por aprovechar y los de los rivales. */
export function Sins({ view, onAction }: { view: GameView; onAction: (action: Action) => void }) {
  const pending = view.boons.filter(isPending);
  const rivals = SIN_IDS.flatMap((sin) => {
    const { by } = view.sins[sin];
    if (by === null || by === view.viewer) return [];
    const action: Action = { type: "borrow", sin };
    return { sin, by, action, problem: whyNot(view, action) };
  });
  const shared = sharedReason(rivals.map(({ problem }) => problem));
  return (
    <>
      {pending.map((sin, i) => (
        <p key={`${sin} ${i}`} className="free">
          <Icon name={sin} size={18} /> {SIN_TEXT[sin].name}: {lower(SIN_TEXT[sin].effect)}
        </p>
      ))}
      {!view.borrowed && (
        <div className="notes rivals-sins">
          <details>
            <summary>
              <Icon name={rivals[0]?.sin ?? "unknown"} size={24} />
              <span>
                <b>Usar el pecado de un rival</b>
                <small>
                  {listText(
                    rivals.map(({ sin }) => SIN_TEXT[sin].name),
                    "o",
                  )}
                  , por {resourceText("souls", RULES.sinPrice)}.
                </small>
              </span>
            </summary>
            <div className="choices">
              <p>Una vez por turno. Las almas son para su dueño.</p>
              <Why>{shared}</Why>
              {rivals.map(({ sin, by, action, problem }) => (
                <button
                  key={sin}
                  type="button"
                  className={`of-${view.players[by].faction}`}
                  disabled={problem !== null}
                  onClick={() => onAction(action)}
                >
                  <Engraving of={sin} />
                  <span>
                    <b>
                      <Icon name={sin} size={18} /> {SIN_TEXT[sin].name}, de {playerName(view, by)}
                    </b>
                    <small>
                      {problem && !shared && <em>{problem} </em>}
                      {SIN_TEXT[sin].effect}
                    </small>
                  </span>
                  <strong className="cost">
                    {RULES.sinPrice} <Icon name="souls" size={16} />
                  </strong>
                </button>
              ))}
            </div>
          </details>
        </div>
      )}
    </>
  );
}

/** Avisa, junto a una acción, de que un poder o un pecado la deja gratis. */
export function Free({ view, action }: { view: GameView; action: Action }) {
  const power = powerFor(view, action);
  const sin = boonFor(view, action);
  if (!power && !sin) return null;
  return (
    <p className="free">
      <Icon name={sin ?? "power"} size={18} /> No gasta acción, por{" "}
      {power ? POWER_TEXT[power].name : sin && SIN_TEXT[sin].name}.
    </p>
  );
}

/** El pecado de un demonio en su casilla de arriba. */
export function SinTag({
  view,
  id,
  choosing,
}: {
  view: GameView;
  id: PlayerId;
  choosing: boolean;
}) {
  const sin = sinOf(view, id);
  return (
    <span className="sin">
      {sin ? (
        <>
          <Icon name={sin} size={14} /> {SIN_TEXT[sin].name}
        </>
      ) : choosing ? (
        "Elige"
      ) : (
        "Sin pecado"
      )}
    </span>
  );
}
