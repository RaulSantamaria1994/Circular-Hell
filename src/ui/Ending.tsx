import { type PlayerId, ranking } from "../engine/index.ts";
import { DemonFace, Portrait } from "./art.tsx";
import { Dialog } from "./Dialog.tsx";
import { eventText, FACTION_TEXT, ORIGIN_TEXT, placeText, playerName, plural } from "./text.ts";
import type { MatchControls } from "./useMatch.ts";

/** El final de la partida: quién ha ganado, cómo, y si se juega otra. */
export function Ending({
  game,
  onExit,
  onRematch,
}: {
  game: MatchControls;
  onExit: () => void;
  onRematch: () => void;
}) {
  const { view, online, error } = game;
  const { story } = view;
  const order = ranking(view);
  const winner = view.players[order[0]];
  const land = (id: PlayerId) => view.sectors.filter((s) => s.owner === id).length;
  return (
    <Dialog
      title={`${FACTION_TEXT[winner.faction].name} gobierna el infierno`}
      className={`handoff of-${winner.faction}`}
    >
      <Portrait faction={winner.faction} />
      {story && <p>El Dominio de cada uno: misiones públicas, misiones secretas y el Trono.</p>}
      {/* Así el final se abre por arriba, y no por los botones. */}
      <ol className="podium" tabIndex={-1} data-autofocus>
        {order.map((id) => (
          <li key={id} className={`of-${view.players[id].faction}`}>
            <DemonFace faction={view.players[id].faction} />
            <b>
              {playerName(view, id)}
              {online && <small>{online.seats[id].name ?? "IA"}</small>}
            </b>
            <span>{plural(land(id), "sector", "sectores")}</span>
            <strong>{view.players[id].dominion}</strong>
            {story && (
              <dl>
                {(["public", "secret", "throne"] as const).map((origin) => (
                  <div key={origin}>
                    <dt>{ORIGIN_TEXT[origin]}</dt>
                    <dd>{story.origins[id][origin]}</dd>
                  </div>
                ))}
              </dl>
            )}
          </li>
        ))}
      </ol>
      {story?.battle && (
        <section className="fiercest">
          <h3>La batalla más dura</h3>
          <p>
            Ronda {story.battle.round}, {placeText(view, story.battle.event.sector)}.{" "}
            {eventText(view, story.battle.event)}
          </p>
        </section>
      )}
      {/* El aviso ocupa el sitio de la frase: los botones no se mueven bajo el dedo. */}
      {error ? (
        <p className="problem" role="alert">
          {error}
        </p>
      ) : (
        <p>
          {online
            ? online.awaited
              ? "Ya te esperan en la sala para la revancha."
              : "La revancha vuelve a la sala con todos en su demonio. Allí se puede cambiar."
            : "La revancha es con las mismas personas, otro tablero y otro orden de turno."}
        </p>
      )}
      <div className="last">
        <button type="button" className="primary" onClick={onRematch}>
          Revancha
        </button>
        <button type="button" onClick={onExit}>
          Volver al inicio
        </button>
      </div>
    </Dialog>
  );
}
