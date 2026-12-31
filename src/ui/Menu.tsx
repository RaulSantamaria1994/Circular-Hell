import { useState } from "react";
import { SKILLS, type Skill } from "../ai/skill.ts";
import { FACTION_IDS, type FactionId } from "../engine/index.ts";
import { Portrait } from "./art.tsx";
import { createRoom } from "./connection.ts";
import { guidedMatch } from "./guide.ts";
import { newMatch } from "./newMatch.ts";
import { lastRoom, loadMatch, type Match } from "./storage.ts";
import { FACTION_TEXT, SKILL_TEXT } from "./text.ts";

/** El juego en un solo fichero se abre sin servidor. */
const HAS_SERVER = import.meta.env.MODE !== "single";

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
  const toggle = (faction: FactionId) =>
    setHumans((now) =>
      now.includes(faction) ? now.filter((f) => f !== faction) : [...now, faction],
    );

  return (
    <main className="menu">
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
      <fieldset className="demons">
        <legend>
          En este dispositivo: toca los demonios que llevan personas. La IA juega el resto.
        </legend>
        {FACTION_IDS.map((faction) => {
          const { name, passive } = FACTION_TEXT[faction];
          const human = humans.includes(faction);
          return (
            <button
              key={faction}
              type="button"
              className={`demon of-${faction}`}
              aria-pressed={human}
              onClick={() => toggle(faction)}
            >
              <Portrait faction={faction} />
              <span>
                <b>{name}</b>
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
        <button
          type="button"
          className="primary"
          disabled={humans.length === 0}
          onClick={() => onStart(newMatch(humans, skill))}
        >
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
