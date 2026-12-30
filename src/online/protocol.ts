// Los mensajes entre la pantalla y el servidor. Todo lo que llega de fuera pasa por `parseMessage`.
import { SKILLS, type Skill } from "../ai/skill.ts";
import {
  type Action,
  BUILDING_IDS,
  CARD_IDS,
  type CardTarget,
  FACTION_IDS,
  type FactionId,
  type GameView,
  MISSION_IDS,
  type PlayerId,
  RULES,
  SIN_IDS,
  TACTIC_IDS,
  type TacticId,
  TECH_BRANCHES,
  UNIT_TYPES,
  type Units,
} from "../engine/index.ts";

export type ClientMessage =
  /** Primer mensaje. La clave la inventa el dispositivo y es lo que permite volver a su asiento. */
  | { type: "hello"; key: string }
  | { type: "sit"; faction: FactionId; name: string }
  | { type: "leave" }
  | { type: "skill"; skill: Skill }
  | { type: "start" }
  /** Con la partida acabada, vuelve a la sala de espera con los mismos asientos. */
  | { type: "rematch" }
  /** `move` es la jugada que estaba viendo quien actúa: si ya ha pasado, la acción no vale. */
  | { type: "act"; move: number; action: Action }
  /** Deshace su última acción. */
  | { type: "undo"; move: number }
  /** Recupera su demonio después de que la IA jugara por agotarse el tiempo. */
  | { type: "back" };

export interface SeatView {
  faction: FactionId;
  /** Apodo, o `null` si el demonio lo lleva la IA. */
  name: string | null;
  online: boolean;
  /** Es de una persona, pero ahora juega la IA. */
  away: boolean;
  /** Ha vuelto sin tiempo y recupera el mando en el turno siguiente. */
  returning: boolean;
}

export interface RoomView {
  phase: "lobby" | "playing" | "over";
  skill: Skill;
  /** Al empezar quedan en orden de turno, y el lugar de cada uno es su `PlayerId`. */
  seats: SeatView[];
  /** Tu asiento, o `null` si no te has sentado. */
  you: PlayerId | null;
  move: number;
  /** Milisegundos que le quedan a quien decide, o `null` si no es una persona. */
  left: number | null;
  /** Si puedes deshacer tu última acción. */
  undo: boolean;
  /** Lo que ve tu demonio, o `null` si no juegas o no ha empezado. */
  view: GameView | null;
}

export type ServerMessage = { type: "room"; room: RoomView } | { type: "error"; reason: string };

/** La sala no existe o se ha borrado. */
export const CLOSE_GONE = 4404;
/** Demasiados mensajes en poco tiempo. */
export const CLOSE_FLOOD = 4408;
export const CLOSE_FULL = 4429;
export const MAX_MESSAGE = 2048;
export const MAX_NAME = 16;

type Data = Record<string, unknown>;
const isData = (value: unknown): value is Data =>
  typeof value === "object" && value !== null && !Array.isArray(value);
const isOneOf = <T>(options: readonly T[], value: unknown): value is T =>
  options.includes(value as T);
const isSector = (value: unknown): value is number =>
  Number.isInteger(value) && (value as number) >= 0 && (value as number) < 21;

/** Sin caracteres invisibles ni espacios de más. */
export const cleanName = (name: string): string =>
  [...name.replace(/[\p{C}\p{Z}]+/gu, " ").trim()].slice(0, MAX_NAME).join("").trim();

export function parseMessage(text: unknown): ClientMessage | null {
  if (typeof text !== "string" || text.length > MAX_MESSAGE) return null;
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return null;
  }
  if (!isData(data)) return null;
  switch (data.type) {
    case "leave":
    case "start":
    case "rematch":
    case "back":
      return { type: data.type };
    case "hello":
      return typeof data.key === "string" && /^[\w-]{20,64}$/.test(data.key)
        ? { type: "hello", key: data.key }
        : null;
    case "sit": {
      const name = typeof data.name === "string" ? cleanName(data.name) : "";
      return name && isOneOf(FACTION_IDS, data.faction)
        ? { type: "sit", faction: data.faction, name }
        : null;
    }
    case "skill":
      return isOneOf(SKILLS, data.skill) ? { type: "skill", skill: data.skill } : null;
    case "act": {
      const action = parseAction(data.action);
      return action && Number.isInteger(data.move)
        ? { type: "act", move: data.move as number, action }
        : null;
    }
    case "undo":
      return Number.isInteger(data.move) ? { type: "undo", move: data.move as number } : null;
    default:
      return null;
  }
}

/** Copia solo los campos conocidos: el motor guarda en la partida parte de lo que recibe. */
export function parseAction(data: unknown): Action | null {
  if (!isData(data)) return null;
  const { type, sector, card } = data;
  switch (type) {
    case "endTurn":
    case "buy":
      return { type };
    case "pick":
    case "borrow":
      return isOneOf(SIN_IDS, data.sin) ? { type, sin: data.sin } : null;
    case "march": {
      const units = parseUnits(data.units);
      return isSector(data.from) && isSector(data.to) && units
        ? { type, from: data.from, to: data.to, units }
        : null;
    }
    case "recruit": {
      const units = parseUnits(data.units);
      return isSector(sector) && units ? { type, sector, units } : null;
    }
    case "build":
      return isSector(sector) && isOneOf(BUILDING_IDS, data.building)
        ? { type, sector, building: data.building }
        : null;
    case "improve":
      return isSector(sector) ? { type, sector } : null;
    case "tactic": {
      const { tactics } = data;
      if (!Array.isArray(tactics) || tactics.length > RULES.battleRounds) return null;
      return tactics.every((id): id is TacticId => isOneOf(TACTIC_IDS, id))
        ? { type, tactics: [...tactics] }
        : null;
    }
    case "research":
      return isOneOf(TECH_BRANCHES, data.branch) ? { type, branch: data.branch } : null;
    case "claim":
    case "swap":
      return isOneOf(MISSION_IDS, data.mission) ? { type, mission: data.mission } : null;
    case "card": {
      if (!isOneOf(CARD_IDS, card)) return null;
      const target = parseTarget(data.target);
      return target && { type, card, target };
    }
    case "twist":
    case "bid": {
      const { ring, spin, souls } = data;
      if (!isOneOf([1, 2, 3] as const, ring) || !isOneOf([1, -1] as const, spin)) return null;
      if (type === "twist") return { type, ring, spin };
      return Number.isInteger(souls) ? { type, ring, spin, souls: souls as number } : null;
    }
    default:
      return null;
  }
}

function parseUnits(data: unknown): Units | null {
  if (!isData(data)) return null;
  const entries = UNIT_TYPES.map((type) => [type, data[type]] as const);
  return entries.every(([, count]) => Number.isInteger(count) && (count as number) >= 0)
    ? (Object.fromEntries(entries) as Units)
    : null;
}

function parseTarget(data: unknown): CardTarget | null {
  if (!isData(data)) return null;
  const { ring, steps, sector, sector2, mission } = data;
  const target: CardTarget = {};
  if (ring !== undefined) {
    if (!isOneOf([1, 2, 3] as const, ring)) return null;
    target.ring = ring;
  }
  if (steps !== undefined) {
    if (!Number.isInteger(steps)) return null;
    target.steps = steps as number;
  }
  if (sector !== undefined) {
    if (!isSector(sector)) return null;
    target.sector = sector;
  }
  if (sector2 !== undefined) {
    if (!isSector(sector2)) return null;
    target.sector2 = sector2;
  }
  if (mission !== undefined) {
    if (!isOneOf(MISSION_IDS, mission)) return null;
    target.mission = mission;
  }
  return target;
}
