import {
  type BattleRound,
  countUnits,
  type GameEvent,
  otherSide,
  type PlayerId,
  type Side,
} from "../engine/index.ts";

/** Lo que puede sonar. «Far» es lo que pasa entre rivales: más bajo y prescindible. */
export type Cue =
  | "march"
  | "recruit"
  | "build"
  | "power"
  | "card"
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

/** Un golpe de sonido: una nota, que puede deslizarse, o ruido filtrado a esa altura. */
interface Note {
  at: number;
  length: number;
  pitch: number;
  to?: number;
  wave: OscillatorType | "noise";
  gain: number;
}

const note = (
  wave: Note["wave"],
  at: number,
  length: number,
  pitch: number,
  gain: number,
  to?: number,
): Note => ({ wave, at, length, pitch, gain, to });

/** Una campana: la nota y dos armónicos que se apagan antes. */
const bell = (at: number, pitch: number, gain: number, length = 0.7): Note[] => [
  note("sine", at, length, pitch, gain),
  note("sine", at, length * 0.6, pitch * 2.76, gain * 0.35),
  note("sine", at, length * 0.3, pitch * 5.4, gain * 0.15),
];
const drum = (at: number, gain: number): Note[] => [
  note("sine", at, 0.28, 130, gain, 42),
  note("noise", at, 0.05, 900, gain * 0.3),
];
/** Un cuerno: dos sierras algo desafinadas. */
const horn = (at: number, pitch: number, gain: number, length: number): Note[] => [
  note("sawtooth", at, length, pitch, gain),
  note("sawtooth", at, length, pitch * 1.006, gain),
];
const rattle = (gain: number): Note[] =>
  [0, 0.07, 0.13, 0.21, 0.27, 0.36].map((at, i) =>
    note("noise", at, 0.035, 1900 + (i % 3) * 700, gain),
  );
const grind = (gain: number): Note[] => [
  note("noise", 0, 0.75, 180, gain * 1.6, 420),
  note("sawtooth", 0, 0.7, 46, gain * 0.5, 62),
  ...drum(0.68, gain * 0.9),
];

const D3 = 146.8;
const F3 = 174.6;
const A3 = 220;
const D4 = 293.7;
const F4 = 349.2;
const A4 = 440;
const D5 = 587.3;

interface Score {
  notes: Note[];
  /** Vibración: milisegundos que vibra y que para, por turnos. */
  buzz?: number[];
}

export const SCORES: Record<Cue, Score> = {
  march: { notes: [...drum(0, 0.4), ...drum(0.16, 0.5)] },
  recruit: {
    notes: [note("sawtooth", 0, 0.38, 70, 0.5, 150), note("noise", 0, 0.35, 400, 0.8, 1400)],
  },
  build: { notes: [...bell(0, 520, 0.26, 0.4), ...bell(0.2, 520, 0.32, 0.6), ...drum(0.2, 0.25)] },
  power: {
    notes: [...bell(0, D4, 0.22), ...bell(0.12, A4, 0.22), ...bell(0.24, D5, 0.26, 0.9)],
  },
  card: { notes: [note("noise", 0, 0.22, 700, 1.8, 3200)] },
  spin: { notes: grind(0.3) },
  spinFar: { notes: grind(0.12) },
  claim: {
    notes: [
      ...horn(0, D3, 0.1, 0.16),
      ...horn(0.16, F3, 0.1, 0.16),
      ...horn(0.32, A3, 0.12, 0.6),
      ...bell(0.32, D5, 0.22, 1),
    ],
    buzz: [40, 60, 90],
  },
  claimFar: { notes: [...bell(0, F4, 0.09, 0.5), ...bell(0.14, D4, 0.09, 0.6)] },
  attacked: {
    notes: [
      ...drum(0, 0.5),
      ...horn(0, 207.7, 0.13, 0.16),
      ...horn(0.2, 207.7, 0.13, 0.16),
      ...horn(0.4, D4, 0.14, 0.5),
      ...drum(0.4, 0.5),
    ],
    buzz: [90, 50, 90],
  },
  hurry: {
    notes: [0, 0.18, 0.36].flatMap((at) => bell(at, A4, 0.24, 0.3)),
    buzz: [60, 60, 60, 60, 60],
  },
  shake: { notes: rattle(0.5), buzz: [15] },
  dice: { notes: rattle(1.1) },
  superior: { notes: [...horn(0, A3, 0.1, 0.12), ...horn(0.12, D4, 0.11, 0.26)] },
  // Un tajo y el golpe.
  kill: { notes: [note("noise", 0, 0.16, 2600, 1.5, 700), ...drum(0.1, 0.5)] },
  fall: {
    notes: [note("sawtooth", 0, 0.34, 120, 0.4, 48), ...drum(0.04, 0.6)],
    buzz: [50],
  },
  // Hierro contra hierro: nadie cae.
  parry: { notes: [...bell(0, 910, 0.16, 0.26), ...bell(0.09, 1180, 0.12, 0.3)] },
  battleWon: {
    notes: [...drum(0, 0.6), ...horn(0, D3, 0.1, 0.18), ...horn(0.2, A3, 0.13, 0.55)],
    buzz: [70],
  },
  battleLost: {
    notes: [...drum(0, 0.6), ...horn(0, F3, 0.1, 0.22), ...horn(0.24, 103.8, 0.13, 0.7)],
    buzz: [120, 70, 160],
  },
  battleFar: { notes: [...rattle(0.4), ...drum(0.42, 0.2)] },
  turn: { notes: [...bell(0, A3, 0.26, 0.9), ...bell(0.22, D4, 0.26, 1.1)], buzz: [50] },
  victory: {
    notes: [
      ...horn(0, D3, 0.1, 0.2),
      ...horn(0.22, F3, 0.1, 0.2),
      ...horn(0.44, A3, 0.1, 0.2),
      ...horn(0.66, D4, 0.12, 1.3),
      ...bell(0.66, D5, 0.2, 1.6),
      ...drum(0, 0.4),
      ...drum(0.66, 0.6),
    ],
    buzz: [80, 60, 80, 60, 240],
  },
  defeat: {
    notes: [
      ...horn(0, A3, 0.1, 0.35),
      ...horn(0.38, F3, 0.1, 0.35),
      ...horn(0.76, 73.4, 0.14, 1.4),
      ...drum(0.76, 0.6),
    ],
    buzz: [300],
  },
};

export const lengthOf = (cue: Cue) =>
  Math.max(...SCORES[cue].notes.map(({ at, length }) => at + length));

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
      case "power":
      case "card":
      case "claim":
      case "turn":
        return event.type;
      case "buy":
      case "bid":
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

const KEY = "circular-hell:sonido";
/** Lo que pasa entre rivales no se acumula: si aún suena algo, se calla. */
const FAR: Cue[] = ["claimFar", "battleFar", "spinFar"];

let on = readPreference();
let context: AudioContext | undefined;
let output: AudioNode | undefined;
let busyUntil = 0;

function readPreference(): boolean {
  try {
    return localStorage.getItem(KEY) !== "no";
  } catch {
    return true;
  }
}

export const soundOn = () => on;

/** Enciende o apaga el sonido y la vibración. Apagar corta lo que esté sonando. */
export function setSound(next: boolean): void {
  on = next;
  try {
    localStorage.setItem(KEY, on ? "sí" : "no");
  } catch {
    // Sin almacenamiento vale hasta cerrar la página.
  }
  if (on) {
    wakeSound();
    return;
  }
  context?.close();
  context = undefined;
  globalThis.navigator?.vibrate?.(0);
}

/** Los navegadores solo dejan sonar tras un toque, y el móvil lo corta al cambiar de aplicación. */
export function wakeSound(): void {
  if (!on || typeof AudioContext === "undefined") return;
  if (!context) {
    context = new AudioContext();
    output = mixer(context);
    busyUntil = 0;
  }
  if (context.state !== "running") context.resume().catch(() => undefined);
}

/** Toca estos sonidos, uno detrás de otro, y hace vibrar el móvil. */
export function play(cues: Cue[]): void {
  if (!on || cues.length === 0 || document.hidden) return;
  const buzz = cues.flatMap((cue) => (SCORES[cue].buzz ? [...SCORES[cue].buzz, 120] : []));
  if (buzz.length > 0) navigator.vibrate?.(buzz);
  if (!context || !output || context.state !== "running") return;
  let at = context.currentTime + 0.02;
  for (const cue of cues) {
    if (FAR.includes(cue) && at < busyUntil) continue;
    score(context, output, cue, at);
    busyUntil = Math.max(busyUntil, at + lengthOf(cue));
    at += lengthOf(cue) * 0.6;
  }
}

/** Salida común: un compresor evita que dos sonidos a la vez saturen. */
export function mixer(audio: BaseAudioContext): AudioNode {
  const compressor = audio.createDynamicsCompressor();
  compressor.connect(audio.destination);
  return compressor;
}

export function score(audio: BaseAudioContext, out: AudioNode, cue: Cue, start: number): void {
  for (const { wave, at, length, pitch, to = pitch, gain } of SCORES[cue].notes) {
    const from = start + at;
    const end = from + length;
    const volume = audio.createGain();
    volume.gain.setValueAtTime(0, from);
    volume.gain.linearRampToValueAtTime(gain, from + 0.008);
    volume.gain.exponentialRampToValueAtTime(0.0005, end);
    volume.connect(out);

    const filter = audio.createBiquadFilter();
    filter.connect(volume);
    let source: OscillatorNode | AudioBufferSourceNode;
    let slide: AudioParam;
    if (wave === "noise") {
      filter.type = "bandpass";
      slide = filter.frequency;
      source = audio.createBufferSource();
      source.buffer = noise(audio);
      source.loop = true;
    } else {
      filter.type = "lowpass";
      filter.frequency.value = wave === "sine" ? 8000 : 1100;
      source = audio.createOscillator();
      source.type = wave;
      slide = source.frequency;
    }
    slide.setValueAtTime(pitch, from);
    slide.exponentialRampToValueAtTime(to, end);
    source.connect(filter);
    source.start(from);
    source.stop(end);
  }
}

const noises = new WeakMap<BaseAudioContext, AudioBuffer>();

function noise(audio: BaseAudioContext): AudioBuffer {
  let buffer = noises.get(audio);
  if (!buffer) {
    buffer = audio.createBuffer(1, audio.sampleRate, audio.sampleRate);
    const samples = buffer.getChannelData(0);
    for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
    noises.set(audio, buffer);
  }
  return buffer;
}
