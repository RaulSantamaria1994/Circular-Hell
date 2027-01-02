import { type GameView, RULES } from "../engine/index.ts";
import { loadVolume, saveVolume, type Volume } from "./storage.ts";

/**
 * Grabaciones de dominio público. Las que se repiten mucho tienen varias tomas: `march-1`, `march-2`.
 * De dónde sale cada una: `docs/CREDITOS.md`.
 */
const files = import.meta.glob<string>("./sounds/*.mp3", { eager: true, import: "default" });
const urls = Object.entries(files).map(([path, url]) => ({
  name: path.replace(/^.*\/|\.mp3$/g, ""),
  url,
}));

/**
 * Las capas del ambiente y los segundos que tarda cada una en dar la vuelta. El fichero guarda un
 * poco más por cada lado, porque al descomprimir un MP3 el principio y el final no quedan exactos.
 */
export const LOOPS = { lava: 24, fire: 29, drone: 24, pulse: 5 };
export type Loop = keyof typeof LOOPS;
export const LOOP_MARGIN = 0.25;

const urlOf = (name: string) => urls.find((clip) => clip.name === name)?.url ?? "";
export const takesOf = (clip: string): string[] =>
  urls.filter(({ name }) => name.replace(/-\d$/, "") === clip).map(({ url }) => url);

/** Lo cerca que está el final, de 0 a 1: por rondas o por el Dominio de quien va primero. */
export function tensionOf({ round, players, winner }: GameView): number {
  if (winner !== null) return 0;
  const best = Math.max(...players.map(({ dominion }) => dominion));
  return Math.min(1, Math.max(round / RULES.maxRounds, best / RULES.dominionGoal));
}

/** Cuánto suena cada capa. La lava y el fuego están siempre; lo demás entra cerca del final. */
export function layersOf(tension: number): Record<Loop, number> {
  const rise = (from: number, to: number) =>
    Math.min(1, Math.max(0, (tension - from) / (to - from)));
  return { lava: 0.7, fire: 0.6, drone: rise(0.4, 0.8) * 0.9, pulse: rise(0.75, 1) * 0.9 };
}

/** La mesa de mezclas, desde el primer toque hasta que se apaga el sonido. */
export interface Desk {
  context: AudioContext;
  effects: GainNode;
  ambience: GainNode;
  /** Las grabaciones ya pedidas; `null` si no se han podido cargar. */
  buffers: Map<string, Promise<AudioBuffer | null>>;
  /** El volumen de cada capa que está sonando. */
  layers: Map<Loop, { level: GainNode; stop: () => void }>;
  /** Hasta cuándo suena lo último que se ha tocado. */
  busyUntil: number;
}

let volume = loadVolume();
let desk: Desk | undefined;
/** La tensión de la partida que se ve, o `null` fuera de ella. */
let tension: number | null = null;
let leaving: ReturnType<typeof setTimeout> | undefined;

export const volumeNow = () => volume;
/** La mesa, si ya puede sonar. */
export const deskNow = () => (desk?.context.state === "running" ? desk : undefined);

/** El oído no es lineal: a mitad de recorrido tiene que sonar a la mitad. */
const gainOf = (level: number) => level * level;

/** Cambia el volumen y lo recuerda. Apagarlo corta lo que esté sonando, y también la vibración. */
export function setVolume(next: Volume): void {
  volume = next;
  saveVolume(volume);
  if (!volume.on) {
    desk?.context.close();
    desk = undefined;
    globalThis.navigator?.vibrate?.(0);
    return;
  }
  wakeSound();
}

/**
 * Los navegadores solo dejan sonar tras un toque, y el móvil lo corta al cambiar de aplicación. Las
 * grabaciones se piden aquí y no al abrir la página: con el sonido apagado no se descargan.
 */
export function wakeSound(): void {
  if (!volume.on || typeof AudioContext === "undefined") return;
  if (!desk) {
    const context = new AudioContext();
    // Un compresor evita que dos sonidos a la vez saturen.
    const output = context.createDynamicsCompressor();
    output.connect(context.destination);
    const [effects, ambience] = [context.createGain(), context.createGain()];
    effects.connect(output);
    ambience.connect(output);
    desk = { context, effects, ambience, buffers: new Map(), layers: new Map(), busyUntil: 0 };
    for (const { name, url } of urls) if (!(name in LOOPS)) bufferOf(desk, url);
  }
  desk.effects.gain.value = gainOf(volume.effects);
  desk.ambience.gain.value = gainOf(volume.ambience);
  if (desk.context.state !== "running") desk.context.resume().catch(() => undefined);
  mixLayers();
}

/** Con la página oculta no suena nada. Sin un toque antes no hay nada que parar ni que reanudar. */
export function followPage(): void {
  if (!desk) return;
  if (!document.hidden) wakeSound();
  else if (desk.context.state === "running") desk.context.suspend().catch(() => undefined);
}

/** Lleva el ambiente a esta tensión, o lo apaga poco a poco con `null`. */
export function setTension(next: number | null): void {
  tension = next;
  mixLayers();
}

function mixLayers(): void {
  if (!desk) return;
  const { context, layers } = desk;
  const wanted = tension === null || volume.ambience === 0 ? null : layersOf(tension);
  clearTimeout(leaving);
  for (const [loop, { level }] of layers)
    level.gain.setTargetAtTime(wanted?.[loop] ?? 0, context.currentTime, wanted ? 2 : 0.4);
  if (!wanted) {
    // La revancha empieza en cuanto acaba la partida: el ambiente sigue sin cortarse.
    leaving = setTimeout(() => {
      for (const { stop } of layers.values()) stop();
      layers.clear();
    }, 2000);
    return;
  }
  for (const loop of Object.keys(wanted) as Loop[])
    if (wanted[loop] > 0 && !layers.has(loop)) startLayer(desk, loop);
}

function startLayer(on: Desk, loop: Loop): void {
  const { context, ambience, layers } = on;
  const level = context.createGain();
  level.gain.value = 0;
  level.connect(ambience);
  const source = context.createBufferSource();
  source.loop = true;
  source.loopStart = LOOP_MARGIN;
  source.loopEnd = LOOP_MARGIN + LOOPS[loop];
  source.connect(level);
  const layer = { level, stop: () => level.disconnect() };
  layers.set(loop, layer);
  bufferOf(on, urlOf(loop)).then((buffer) => {
    if (on !== desk || layers.get(loop) !== layer) return;
    // Sin la grabación se deja el hueco, para pedirla otra vez en el próximo toque.
    if (!buffer) {
      layers.delete(loop);
      return;
    }
    source.buffer = buffer;
    source.start(0, LOOP_MARGIN);
    layer.stop = () => {
      source.stop();
      level.disconnect();
    };
    mixLayers();
  });
}

/** Cuánto se espera una grabación que aún se está descargando. Más tarde ya no viene a cuento. */
const LATE = 1;
const lastTake = new Map<string, string>();

/** Toca un sonido. Si tiene varias tomas, otra que la última vez y con el tono algo cambiado. */
export function strike(on: Desk, clip: string, at: number, gain = 1): void {
  const takes = takesOf(clip);
  const others = takes.filter((url) => takes.length === 1 || url !== lastTake.get(clip));
  const url = others[Math.floor(Math.random() * others.length)];
  lastTake.set(clip, url);
  bufferOf(on, url).then((buffer) => {
    const { context, effects } = on;
    if (!buffer || on !== desk || context.currentTime > at + LATE) return;
    const source = context.createBufferSource();
    source.buffer = buffer;
    // Las melodías solo tienen una toma, y van siempre en su tono.
    if (takes.length > 1) source.playbackRate.value = 0.96 + Math.random() * 0.08;
    const level = context.createGain();
    level.gain.value = gain;
    source.connect(level);
    level.connect(effects);
    source.start(Math.max(at, context.currentTime));
  });
}

function bufferOf({ context, buffers }: Desk, url: string): Promise<AudioBuffer | null> {
  const known = buffers.get(url);
  if (known) return known;
  const buffer = bytesOf(url)
    .then((bytes) => context.decodeAudioData(bytes))
    .catch(() => {
      // Sin red: se vuelve a pedir la próxima vez que haga falta.
      buffers.delete(url);
      return null;
    });
  buffers.set(url, buffer);
  return buffer;
}

/** En el fichero único, los sonidos van dentro de la página, y algunos sitios no dejan pedirlos. */
async function bytesOf(url: string): Promise<ArrayBuffer> {
  if (url.startsWith("data:")) {
    const text = atob(url.slice(url.indexOf(",") + 1));
    return Uint8Array.from(text, (letter) => letter.charCodeAt(0)).buffer;
  }
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${response.status} ${url}`);
  return response.arrayBuffer();
}
