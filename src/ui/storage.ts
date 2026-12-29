import { SKILLS, type Skill } from "../ai/skill.ts";
import { type GameState, STATE_VERSION } from "../engine/index.ts";
import type { LessonId } from "./guide.ts";

export interface Match {
  state: GameState;
  /** Qué asientos lleva una persona. */
  humans: boolean[];
  /** Nivel de la IA. Las partidas guardadas sin él siguen en el más alto. */
  skill?: Skill;
  /** Lo aprendido en una partida guiada. */
  guide?: LessonId[];
}

const KEY = "circular-hell:partida";

export function saveMatch(match: Match | null): void {
  try {
    if (match) localStorage.setItem(KEY, JSON.stringify(match));
    else localStorage.removeItem(KEY);
  } catch {
    // Sin almacenamiento la partida sigue; solo se pierde al cerrar.
  }
}

/** La partida guardada, o `null` si no hay, no se puede leer o es de otra versión. */
export function parseMatch(text: string | null): Match | null {
  if (!text) return null;
  try {
    const match = JSON.parse(text) as Match;
    const { state, humans } = match;
    const valid =
      state.version === STATE_VERSION &&
      state.winner === null &&
      state.sectors.length === 21 &&
      state.players.length === 4 &&
      humans.length === 4 &&
      (match.skill === undefined || SKILLS.includes(match.skill)) &&
      (match.guide === undefined || Array.isArray(match.guide));
    return valid ? match : null;
  } catch {
    return null;
  }
}

export function loadMatch(): Match | null {
  try {
    return parseMatch(localStorage.getItem(KEY));
  } catch {
    return null;
  }
}
