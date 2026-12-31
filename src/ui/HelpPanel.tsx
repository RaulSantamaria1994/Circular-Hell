import type { GameView, PlayerId } from "../engine/index.ts";
import { Portrait } from "./art.tsx";
import { Dialog } from "./Dialog.tsx";
import { demonNotes, type Note } from "./help.ts";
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
  sheet: PlayerId;
  onClose: () => void;
}) {
  const { faction } = view.players[sheet];
  const { name, passive } = FACTION_TEXT[faction];
  return (
    <Dialog title={name} className={`help of-${faction}`} onClose={onClose}>
      <Portrait faction={faction} />
      <p>{passive}</p>
      <Notes notes={demonNotes(view, sheet)} />
      <button type="button" className="primary sticky" onClick={onClose}>
        Volver
      </button>
    </Dialog>
  );
}
