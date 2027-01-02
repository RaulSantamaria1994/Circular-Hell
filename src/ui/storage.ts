import { SKILLS, type Skill } from "../ai/skill.ts";
import { type GameState, RULES, STATE_VERSION } from "../engine/index.ts";
import type { LessonId } from "./guide.ts";
import type { Heard } from "./sound.ts";

export interface Match {
  state: GameState;
  /** Qué asientos lleva una persona. */
  humans: boolean[];
  /** Nivel de la IA. */
  skill: Skill;
  /** Los estados a los que se puede volver en este turno. */
  past?: GameState[];
  /** Lo que enseñó cada una de las acciones que se pueden deshacer. */
  taught?: LessonId[][];
  /** Lo aprendido en una partida guiada. */
  guide?: LessonId[];
}

const KEY = "circular-hell:partida";

/** Sin almacenamiento el juego sigue; solo se olvida al cerrar. */
function read(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}
function write(key: string, value: string | null): void {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch {
    // Nada que hacer.
  }
}

export const saveMatch = (match: Match | null) => write(KEY, match && JSON.stringify(match));

/** La partida guardada, o `null` si no hay, no se puede leer o es de otra versión. */
export function parseMatch(text: string | null): Match | null {
  if (!text) return null;
  try {
    // Las partidas guardadas antes de que hubiera niveles se jugaban en el más alto.
    const match: Match = { skill: "hard", ...JSON.parse(text) };
    const { state, humans } = match;
    const valid =
      state.version === STATE_VERSION &&
      state.winner === null &&
      state.sectors.length === 21 &&
      state.players.length === 4 &&
      humans.length === 4 &&
      SKILLS.includes(match.skill) &&
      (match.past === undefined || Array.isArray(match.past)) &&
      (match.taught === undefined || Array.isArray(match.taught)) &&
      (match.guide === undefined || Array.isArray(match.guide));
    return valid ? match : null;
  } catch {
    return null;
  }
}

export const loadMatch = () => parseMatch(read(KEY));

const THROWN = "circular-hell:dados";

/**
 * Las rondas que ya se han tirado en esta pantalla. Las últimas se guardan, para no volver a tirarlas
 * al recargar en mitad de una batalla (`fighting`). `room` es la sala, o nada en una partida local.
 */
export function keepHeard(room: string, fighting: boolean): Heard {
  const saved = fighting ? read(THROWN)?.split(" ") : undefined;
  const heard = new Set(saved?.[0] === `:${room}` ? saved.slice(1) : []);
  // Lo de otra partida no vale: los números de sus batallas se repiten.
  if (!fighting) write(THROWN, null);
  return {
    has: (key) => heard.has(key),
    add(key) {
      heard.add(key);
      write(THROWN, [`:${room}`, ...[...heard].slice(-RULES.battleRounds)].join(" "));
      return this as Set<string>;
    },
  };
}

/** Los volúmenes van de 0 a 1. Callarlo todo no los cambia. */
export interface Volume {
  on: boolean;
  effects: number;
  ambience: number;
}

const SOUND = "circular-hell:sonido";
const VOLUME = "circular-hell:volumen";

export function loadVolume(): Volume {
  const [effects, ambience] = (read(VOLUME) ?? "").split(" ").map(Number.parseFloat);
  const level = (saved: number | undefined, usual: number) =>
    saved !== undefined && saved >= 0 && saved <= 1 ? saved : usual;
  return {
    on: read(SOUND) !== "no",
    effects: level(effects, 0.8),
    ambience: level(ambience, 0.5),
  };
}
export function saveVolume({ on, effects, ambience }: Volume): void {
  write(SOUND, on ? "sí" : "no");
  write(VOLUME, `${effects} ${ambience}`);
}

const DEVICE = "circular-hell:dispositivo";
const NICKNAME = "circular-hell:apodo";
const ROOM = "circular-hell:sala";

let device: string | null = null;
/** La clave con la que este dispositivo recupera su demonio en una sala. No dice nada de la persona. */
export function deviceKey(): string {
  device ??= read(DEVICE);
  if (!device) {
    device = [...crypto.getRandomValues(new Uint8Array(16))]
      .map((byte) => byte.toString(16).padStart(2, "0"))
      .join("");
    write(DEVICE, device);
  }
  return device;
}

export const nickname = () => read(NICKNAME) ?? "";
export const saveNickname = (name: string) => write(NICKNAME, name);
/** La última sala en la que te sentaste, para volver desde la portada. */
export const lastRoom = () => read(ROOM);
export const rememberRoom = (code: string) => write(ROOM, code);
/** Mirar otra sala no hace olvidar la tuya. */
export const forgetRoom = (code: string) => {
  if (lastRoom() === code) write(ROOM, null);
};
