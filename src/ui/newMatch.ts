// Cómo empieza una partida en este dispositivo.
import type { Skill } from "../ai/skill.ts";
import { createGame, FACTION_IDS, type FactionId } from "../engine/index.ts";
import type { Match } from "./storage.ts";

const randomSeed = () => crypto.getRandomValues(new Uint32Array(1))[0];

/** Orden de turno al azar: así ningún demonio sale siempre primero. */
function shuffled(items: FactionId[]): FactionId[] {
  return items
    .map((item) => ({ item, key: randomSeed() }))
    .sort((a, b) => a.key - b.key)
    .map(({ item }) => item);
}

/** Una partida nueva. `people` son los demonios que llevan personas. */
export function newMatch(people: FactionId[], skill: Skill): Match {
  const factions = shuffled(FACTION_IDS);
  return {
    state: createGame({ seed: randomSeed(), factions }),
    humans: factions.map((faction) => people.includes(faction)),
    skill,
  };
}

/** Otra partida con las mismas personas en los mismos demonios. */
export function rematch({ state, humans, skill }: Match): Match {
  const people = state.players.filter(({ id }) => humans[id]).map(({ faction }) => faction);
  return newMatch(people, skill);
}
