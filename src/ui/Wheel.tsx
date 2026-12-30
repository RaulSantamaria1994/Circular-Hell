import {
  type GameView,
  isSameSpin,
  isWheelHeld,
  leadingSpin,
  type SpinRing,
  soulsOn,
  WHEEL_FACES,
  type WheelFace,
  whyNot,
} from "../engine/index.ts";
import { Dialog } from "./Dialog.tsx";
import { Notes, Why } from "./HelpPanel.tsx";
import { wheelNotes, wheelText } from "./help.ts";
import { Icon } from "./icons.tsx";
import { capital, playerName, RING_TEXT, resourceText, sideText } from "./text.ts";

const faceText = ({ ring, spin }: WheelFace) => `${RING_TEXT[ring]}, ${sideText(spin)}`;

/** Quién ha puesto almas en un giro, en orden de turno, y cuántas. */
function backers(view: GameView, face: WheelFace): string[] {
  return view.players.flatMap(({ id }) => {
    const souls = soulsOn({ bids: view.bids.filter((bid) => bid.player === id) }, face);
    return souls > 0 ? [`${playerName(view, id)}: ${souls}.`] : [];
  });
}

/** Cómo va un giro: si gana, si es el anunciado y quién lo apoya. */
function standing(view: GameView, face: WheelFace): string[] {
  const lines = backers(view, face);
  if (isSameSpin(face, view.wheel)) lines.unshift("Lo anuncia la rueda.");
  if (isSameSpin(face, leadingSpin(view)))
    lines.unshift(isWheelHeld(view, face) ? "Va ganando, pero está anclado." : "Va ganando.");
  return lines;
}

/** La rueda y sus seis giros. En tu turno, tocar uno abre la puja por él. */
export function WheelDialog({
  view,
  onPick,
  onClose,
}: {
  view: GameView;
  /** Falta fuera de tu turno. */
  onPick?: (face: WheelFace) => void;
  onClose: () => void;
}) {
  return (
    <Dialog title="La rueda" className="help" onClose={onClose}>
      <p>{wheelText}</p>
      <p>{onPick ? "Toca un giro para pujar por él." : "Se puja en tu turno."}</p>
      <div className="choices">
        {WHEEL_FACES.map((face) => (
          <button
            key={faceText(face)}
            type="button"
            className={isSameSpin(face, leadingSpin(view)) ? "special" : undefined}
            disabled={!onPick}
            onClick={() => onPick?.(face)}
          >
            <Icon name="spin" size={26} flip={face.spin < 0} />
            <span>
              <b>{capital(faceText(face))}</b>
              <small>{standing(view, face).join(" ")}</small>
            </span>
            <strong className="cost">
              {soulsOn(view, face)} <Icon name="souls" size={16} />
            </strong>
          </button>
        ))}
      </div>
      <Notes notes={wheelNotes(view)} />
      <button type="button" className="primary sticky" onClick={onClose}>
        Volver
      </button>
    </Dialog>
  );
}

/** La puja, de alma en alma, mientras el tablero enseña cómo quedaría. */
export function BidPanel({
  view,
  face,
  onChange,
  onBid,
  onClose,
}: {
  view: GameView;
  face: WheelFace;
  onChange: (face: WheelFace) => void;
  onBid: () => void;
  onClose: () => void;
}) {
  const problem = whyNot(view, { type: "bid", ...face, souls: 1 });
  const lines = standing(view, face);
  const leading = leadingSpin(view);
  if (!isSameSpin(face, leading)) {
    const souls = resourceText("souls", soulsOn(view, leading));
    lines.push(`Va ganando el ${faceText(leading)}, con ${souls}.`);
  }
  return (
    <section className="panel">
      <h2>Pujar por la rueda</h2>
      <p>El tablero enseña cómo quedaría. Las almas que pongas se pierden.</p>
      <RingChoice ring={face.ring} onChange={(ring) => onChange({ ...face, ring })} />
      <div className="segments">
        {([-1, 1] as const).map((spin) => (
          <button
            key={spin}
            type="button"
            aria-pressed={spin === face.spin}
            onClick={() => onChange({ ...face, spin })}
          >
            <Icon name="spin" size={18} flip={spin < 0} /> {sideText(spin)}
          </button>
        ))}
      </div>
      <p aria-live="polite">
        <b>Este giro tiene {resourceText("souls", soulsOn(view, face))}.</b> {lines.join(" ")}
      </p>
      <Why>{problem}</Why>
      <div className="row">
        <button type="button" className="primary" disabled={problem !== null} onClick={onBid}>
          Poner 1 alma
        </button>
        <button type="button" onClick={onClose}>
          Cerrar
        </button>
      </div>
    </section>
  );
}

const NEVER = () => false;

export function RingChoice({
  ring,
  held = NEVER,
  heldText,
  onChange,
}: {
  ring: SpinRing;
  /** Anillos que no se pueden elegir, y por qué. */
  held?: (ring: SpinRing) => boolean;
  heldText?: string;
  onChange: (ring: SpinRing) => void;
}) {
  return (
    <div className="segments">
      {([1, 2, 3] as SpinRing[]).map((id) => (
        <button
          key={id}
          type="button"
          aria-pressed={id === ring}
          disabled={held(id)}
          onClick={() => onChange(id)}
        >
          {RING_TEXT[id].replace("anillo ", "")}
          {held(id) && `, ${heldText}`}
        </button>
      ))}
    </div>
  );
}
