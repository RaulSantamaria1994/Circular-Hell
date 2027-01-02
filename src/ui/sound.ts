import {
  type BattleRound,
  countUnits,
  type GameEvent,
  otherSide,
  type PlayerId,
  type Side,
} from "../engine/index.ts";
import { deskNow, strike, volumeNow } from "./audio.ts";

/** Lo que puede sonar. «Far» es lo que pasa entre rivales: más bajo y prescindible. */
export type Cue =
  | "march"
  | "recruit"
  | "build"
  | "reveal"
  | "power"
  | "card"
  | "coins"
  | "spin"
  | "spinFar"
  | "claim"
  | "claimFar"
  | "attacked"
  | "hurry"
  | "shake"
  | "dice"
  | "superior"
  | "kill"
  | "fall"
  | "parry"
  | "battleWon"
  | "battleLost"
  | "battleFar"
  | "turn"
  | "victory"
  | "defeat";

interface Score {
  /** El sonido que se toca, si no se llama como el aviso. */
  clip?: string;
  gain?: number;
  /** Segundos que pasan hasta que puede sonar lo siguiente. La cola sigue por debajo. */
  length: number;
  /** Vibración: milisegundos que vibra y que para, por turnos. */
  buzz?: number[];
}

/** Las tropas tardan en llegar lo mismo que en verse: el golpe ya está dentro de la grabación. */
export const SCORES: Record<Cue, Score> = {
  march: { length: 0.5 },
  recruit: { length: 0.55 },
  build: { length: 0.5 },
  reveal: { length: 0.35 },
  power: { length: 0.8 },
  card: { length: 0.4 },
  coins: { length: 0.8 },
  spin: { length: 0.8 },
  spinFar: { clip: "spin", gain: 0.4, length: 0.8 },
  claim: { length: 1.1, buzz: [40, 60, 90] },
  claimFar: { clip: "superior", gain: 0.4, length: 0.6 },
  attacked: { length: 1, buzz: [90, 50, 90] },
  hurry: { length: 0.9, buzz: [60, 60, 60, 60, 60] },
  shake: { length: 0.3, buzz: [15] },
  dice: { length: 0.6 },
  superior: { length: 0.5 },
  kill: { length: 0.45 },
  fall: { length: 0.5, buzz: [50] },
  parry: { length: 0.4 },
  battleWon: { clip: "won", length: 1, buzz: [70] },
  battleLost: { clip: "lost", length: 1.3, buzz: [120, 70, 160] },
  battleFar: { clip: "dice", gain: 0.4, length: 0.6 },
  turn: { length: 0.8, buzz: [50] },
  victory: { length: 2.2, buzz: [80, 60, 80, 60, 240] },
  defeat: { length: 2.8, buzz: [300] },
};

export const clipOf = (cue: Cue) => SCORES[cue].clip ?? cue;

export type BattleEvent = Extract<GameEvent, { type: "battle" }>;

/** El bando de estas personas en una batalla suya. Si se atacan entre ellas, el de quien mira. */
export function sideSeen(
  { attack, defense }: Pick<BattleEvent, "attack" | "defense">,
  humans: boolean[],
  viewer: PlayerId | null,
): Side {
  const attacks = attack.player !== null && humans[attack.player];
  const defends = defense.player !== null && humans[defense.player];
  return attacks && !(defends && defense.player === viewer) ? "attack" : "defense";
}

/**
 * Qué suena con estos sucesos, en orden y sin repetir. Una batalla entre dos personas suena como le
 * va a quien tiene el dispositivo.
 */
export function cuesOf(
  events: GameEvent[],
  humans: boolean[],
  holder: PlayerId | null = null,
): Cue[] {
  const cues = events.map((event): Cue | null => {
    if (event.type === "battle") {
      const fighters = [event.attack.player, event.defense.player];
      if (!fighters.some((id) => id !== null && humans[id])) return "battleFar";
      const attacking = sideSeen(event, humans, holder) === "attack";
      return event.attackerWins === attacking ? "battleWon" : "battleLost";
    }
    // La rueda del final de ronda no es de nadie y mueve el tablero de todos.
    if (event.type === "rotate")
      return event.player === null || humans[event.player] ? "spin" : "spinFar";
    if (event.type === "over") return humans[event.winner] ? "victory" : "defeat";
    if (!("player" in event)) return null;
    if (!humans[event.player]) return event.type === "claim" ? "claimFar" : null;
    switch (event.type) {
      case "march":
      case "recruit":
      case "build":
      case "reveal":
      case "power":
      case "card":
      case "claim":
      case "turn":
        return event.type;
      // La cosecha y las pujas se cuentan en monedas.
      case "harvest":
      case "bid":
        return "coins";
      case "buy":
      case "swap":
      case "undo":
      case "pick":
        return "card";
      case "sin":
        return event.from === null ? null : "card";
      default:
        return null;
    }
  });
  const heard = new Set(cues.filter((cue) => cue !== null));
  // La batalla ya cuenta la marcha, y el final de la partida, todo lo demás.
  if (heard.has("battleWon") || heard.has("battleLost")) heard.delete("march");
  // Quien elige pecado el último puede empezar turno: suena el turno, y las monedas llegan a tiempo.
  if (heard.has("turn")) heard.delete("card");
  if (heard.has("victory")) return ["victory"];
  if (heard.has("defeat")) return ["defeat"];
  return [...heard];
}

/** Lo que suena al caer los dados de una ronda, desde el bando de quien mira. */
export function roundCues(round: BattleRound, mine: Side): Cue[] {
  const killed = countUnits(round[otherSide(mine)].losses) > 0;
  const lost = countUnits(round[mine].losses) > 0;
  const cues: Cue[] = [];
  if (round.superior === mine) cues.push("superior");
  if (killed) cues.push("kill");
  if (lost) cues.push("fall");
  if (!killed && !lost) cues.push("parry");
  return cues;
}

/** Lo que suena al enseñar una ronda de una batalla acabada. La última dice además cómo le ha ido. */
export function reportCues(battle: BattleEvent, mine: Side, index: number): Cue[] {
  const cues = battle.rounds[index] ? roundCues(battle.rounds[index], mine) : [];
  if (index >= battle.rounds.length - 1)
    cues.push(battle.attackerWins === (mine === "attack") ? "battleWon" : "battleLost");
  return cues;
}

/** Lo que suena al llegar unos sucesos. Cómo acaba una batalla propia se oye al enseñarlo. */
export const newsCues = (events: GameEvent[], humans: boolean[], holder: PlayerId | null) =>
  cuesOf(events, humans, holder).filter((cue) => cue !== "battleWon" && cue !== "battleLost");

/** Las rondas de batalla que ya han sonado. */
export type Heard = Pick<Set<string>, "has" | "add">;

const roundKey = (battle: number, index: number) => `${battle}:${index}`;
export const wasHeard = (heard: Heard, battle: number, index: number): boolean =>
  heard.has(roundKey(battle, index));

/** Apunta que suena una ronda. Devuelve `false` si ya había sonado. */
export function hear(heard: Heard, battle: number, index: number): boolean {
  if (wasHeard(heard, battle, index)) return false;
  heard.add(roundKey(battle, index));
  return true;
}

/** Lo que pasa entre rivales no se acumula: si aún suena algo, se calla. */
const FAR: Cue[] = ["claimFar", "battleFar", "spinFar"];

/** Toca estos sonidos, uno detrás de otro, y hace vibrar el móvil. */
export function play(cues: Cue[]): void {
  if (!volumeNow().on || cues.length === 0 || document.hidden) return;
  const buzz = cues.flatMap((cue) => (SCORES[cue].buzz ? [...SCORES[cue].buzz, 120] : []));
  if (buzz.length > 0) navigator.vibrate?.(buzz);
  const desk = deskNow();
  if (!desk) return;
  let at = desk.context.currentTime + 0.02;
  for (const cue of cues) {
    if (FAR.includes(cue) && at < desk.busyUntil) continue;
    strike(desk, clipOf(cue), at, SCORES[cue].gain);
    at += SCORES[cue].length;
    desk.busyUntil = Math.max(desk.busyUntil, at);
  }
}
