import type { GameView, PlayerId } from "../engine/index.ts";
import { Dialog } from "./Dialog.tsx";
import { demonNotes, type Note, wheelNotes } from "./help.ts";
import { Icon } from "./icons.tsx";
import { FACTION_TEXT } from "./text.ts";

/** Explicaciones cerradas: se lee un resumen de cada una y se despliega la que interesa. */
export function Notes({ notes }: { notes: Note[] }) {
  return (
    <div className="notes">
      {notes.map(({ icon, title, line, more }) => (
        <details key={icon}>
          <summary>
            <Icon name={icon} size={24} />
            <span>
              <b>{title}</b>
              <small>{line}</small>
            </span>
          </summary>
          {more.map((text) => (
            <p key={text}>{text}</p>
          ))}
        </details>
      ))}
    </div>
  );
}

/** Por qué no se puede pulsar un botón. A la vista, porque con el dedo no se puede pasar por encima. */
export const Why = ({ children }: { children: string | null }) =>
  children && <p className="why">{children}</p>;

/** Lo que se ha tocado para saber qué es: un demonio o la rueda. */
export type Sheet = PlayerId | "wheel";

export function HelpDialog({
  view,
  sheet,
  onClose,
}: {
  view: GameView;
  sheet: Sheet;
  onClose: () => void;
}) {
  const faction = sheet === "wheel" ? null : view.players[sheet].faction;
  const { name, sin, passive } = faction
    ? FACTION_TEXT[faction]
    : { name: "La rueda", sin: null, passive: null };
  return (
    <Dialog
      title={sin ? `${name}, ${sin}` : name}
      className={faction ? `help of-${faction}` : "help"}
      onClose={onClose}
    >
      {passive && <p>{passive}</p>}
      <Notes notes={sheet === "wheel" ? wheelNotes(view) : demonNotes(view, sheet)} />
      <button type="button" className="primary sticky" onClick={onClose}>
        Volver
      </button>
    </Dialog>
  );
}
