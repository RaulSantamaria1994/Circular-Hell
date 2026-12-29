import { useState } from "react";
import { SKILLS, type Skill } from "../ai/skill.ts";
import { createGame, FACTION_IDS, type FactionId, viewFor } from "../engine/index.ts";
import { Board } from "./Board.tsx";
import { createRoom } from "./connection.ts";
import { guidedMatch } from "./guide.ts";
import { Icon } from "./icons.tsx";
import { lastRoom, loadMatch, type Match } from "./storage.ts";
import { FACTION_TEXT, SKILL_TEXT } from "./text.ts";

const randomSeed = () => crypto.getRandomValues(new Uint32Array(1))[0];

/** Orden de turno al azar: así ningún demonio sale siempre primero. */
function shuffled(items: FactionId[]): FactionId[] {
  return items
    .map((item) => ({ item, key: randomSeed() }))
    .sort((a, b) => a.key - b.key)
    .map(({ item }) => item);
}

/** Tablero de la portada: todos los sectores a la vista, sin partida detrás. */
const showcase = (() => {
  const state = createGame({ seed: 6 });
  for (const sector of state.sectors) sector.revealed = true;
  return viewFor(state, 0);
})();
/** El juego en un solo fichero se abre sin servidor. */
const HAS_SERVER = import.meta.env.MODE !== "single";
const NO_TARGETS = new Map<number, string>();

export function Menu({
  onStart,
  onRules,
  onRoom,
}: {
  onStart: (match: Match) => void;
  onRules: () => void;
  onRoom: (code: string) => void;
}) {
  const [saved] = useState(loadMatch);
  const [humans, setHumans] = useState<FactionId[]>(["baal"]);
  const [skill, setSkill] = useState<Skill>("normal");
  const [turns, setTurns] = useState(0);
  const start = () => {
    const factions = shuffled(FACTION_IDS);
    onStart({
      state: createGame({ seed: randomSeed(), factions }),
      humans: factions.map((faction) => humans.includes(faction)),
      skill,
    });
  };
  const toggle = (faction: FactionId) => {
    setTurns(turns + 1);
    setHumans((now) =>
      now.includes(faction) ? now.filter((f) => f !== faction) : [...now, faction],
    );
  };

  return (
    <main className="menu">
      <div className="showcase" aria-hidden="true" inert>
        <Board
          view={{ ...showcase, rotation: [0, turns, -turns, turns] }}
          selected={null}
          targets={NO_TARGETS}
          preview={new Map()}
        />
      </div>
      <div className="masthead">
        <h1>Circular Hell</h1>
        <p>Cuatro demonios, un trono y un infierno que gira bajo sus pies.</p>
        <div className="start">
          <button type="button" onClick={() => onStart(guidedMatch())}>
            ¿Primera vez? Juega una partida guiada
          </button>
          {HAS_SERVER && <RoomButtons onRoom={onRoom} />}
        </div>
      </div>
      <fieldset>
        <legend>
          En este dispositivo: toca los demonios que llevan personas. La IA juega el resto.
        </legend>
        {FACTION_IDS.map((faction) => {
          const { name, sin, passive } = FACTION_TEXT[faction];
          const human = humans.includes(faction);
          return (
            <button
              key={faction}
              type="button"
              className={`demon of-${faction}`}
              aria-pressed={human}
              onClick={() => toggle(faction)}
            >
              <Icon name={faction} size={56} />
              <span>
                <b>{name}</b>
                <i>{sin}</i>
                <small>{passive}</small>
              </span>
              <em>{human ? "Persona" : "IA"}</em>
            </button>
          );
        })}
      </fieldset>
      {humans.length < FACTION_IDS.length && (
        <fieldset>
          <legend>Nivel de la IA. {SKILL_TEXT[skill].detail}</legend>
          <div className="segments">
            {SKILLS.map((id) => (
              <button
                key={id}
                type="button"
                aria-pressed={id === skill}
                onClick={() => setSkill(id)}
              >
                {SKILL_TEXT[id].name}
              </button>
            ))}
          </div>
        </fieldset>
      )}
      <div className="start">
        <button type="button" className="primary" disabled={humans.length === 0} onClick={start}>
          {humans.length === 0 ? "Elige al menos un demonio" : "Empezar partida"}
        </button>
        {saved && (
          <button type="button" onClick={() => onStart(saved)}>
            Continuar la partida, ronda {saved.state.round}
            {saved.humans.includes(false) &&
              `, IA en ${SKILL_TEXT[saved.skill].name.toLowerCase()}`}
          </button>
        )}
        <button type="button" onClick={onRules}>
          Cómo se juega
        </button>
      </div>
    </main>
  );
}

function RoomButtons({ onRoom }: { onRoom: (code: string) => void }) {
  const [last] = useState(lastRoom);
  const [creating, setCreating] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const create = async () => {
    setCreating(true);
    setProblem(null);
    const made = await createRoom();
    setCreating(false);
    if ("code" in made) onRoom(made.code);
    else setProblem(made.problem);
  };
  return (
    <>
      {last && (
        <button type="button" onClick={() => onRoom(last)}>
          Volver a la partida a distancia
        </button>
      )}
      <button type="button" disabled={creating} onClick={create}>
        {creating ? "Creando la sala" : "Jugar a distancia"}
      </button>
      {problem && (
        <p className="problem" role="alert">
          {problem}
        </p>
      )}
    </>
  );
}
