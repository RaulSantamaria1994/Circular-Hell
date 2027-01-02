import { readdirSync, readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { GameView } from "../src/engine/index.ts";
import { LOOP_MARGIN, LOOPS, layersOf, takesOf, tensionOf } from "../src/ui/audio.ts";
import { SoundPanel } from "../src/ui/SoundPanel.tsx";
import { type Cue, clipOf, SCORES } from "../src/ui/sound.ts";

const SOUNDS = "src/ui/sounds";
const files = readdirSync(SOUNDS);

describe("las grabaciones", () => {
  it("cada sonido tiene la suya, y ninguna sobra", () => {
    const clips = (Object.keys(SCORES) as Cue[]).map(clipOf);
    for (const clip of clips) expect(takesOf(clip), clip).not.toEqual([]);
    const used = new Set<string>([...clips, ...Object.keys(LOOPS)]);
    for (const file of files) expect(used).toContain(file.replace(/(-\d)?\.mp3$/, ""));
  });

  it("todas están en los créditos, con de quién son y de dónde salen", () => {
    const rows = readFileSync("docs/CREDITOS.md", "utf8")
      .split("\n")
      .filter((line) => line.startsWith("| `"))
      .map((line) => line.split("|").map((cell) => cell.trim()));
    const sounds = rows.filter(([, names]) => names.includes(".mp3"));
    const named = sounds.flatMap(([, names]) =>
      [...names.matchAll(/`([\w-]+\.mp3)`/g)].map(([, name]) => name),
    );
    expect(named.toSorted()).toEqual(files.toSorted());
    for (const [, names, what, source] of sounds) {
      expect(what, names).not.toBe("");
      expect(source, names).toMatch(/Kenney|VSCO|VCSL|Ambrym|Neuffen/);
    }
  });

  it("no pesan demasiado para un móvil", () => {
    const weight = files.reduce((sum, file) => sum + readFileSync(`${SOUNDS}/${file}`).length, 0);
    expect(weight).toBeLessThan(1_000_000);
  });
});

describe("el ambiente", () => {
  const view = (round: number, best: number, winner: number | null = null) =>
    ({ round, winner, players: [{ dominion: 1 }, { dominion: best }] }) as object as GameView;

  it("la tensión la marca lo que esté más cerca de acabar la partida", () => {
    expect(tensionOf(view(3, 2))).toBeCloseTo(0.2);
    expect(tensionOf(view(3, 16))).toBeCloseTo(0.8);
    expect(tensionOf(view(15, 2))).toBe(1);
    expect(tensionOf(view(9, 31))).toBe(1);
    expect(tensionOf(view(15, 31, 1))).toBe(0);
  });

  it("primero entran los violonchelos y luego el latido", () => {
    const start = layersOf(0);
    expect(start).toMatchObject({ drone: 0, pulse: 0 });
    expect(start.lava).toBeGreaterThan(0);
    expect(layersOf(0.7).drone).toBeGreaterThan(0);
    expect(layersOf(0.7).pulse).toBe(0);
    expect(layersOf(1).pulse).toBeGreaterThan(0);
    expect(layersOf(1).lava).toBe(start.lava);
  });
});

/** Un navegador con lo justo: apunta lo que arranca y deja mover el reloj. */
async function browser(saved: Record<string, string> = {}) {
  vi.resetModules();
  const page = { hidden: false };
  const vibrate = vi.fn();
  const clock = { now: 0 };
  const started: { url: string; loop: boolean; end: number }[] = [];
  const contexts: { state: string }[] = [];
  const param = () => ({ value: 1, setTargetAtTime: vi.fn() });
  const node = () => ({ connect: vi.fn(), disconnect: vi.fn(), gain: param() });
  class FakeAudio {
    state = "running";
    destination = {};
    constructor() {
      contexts.push(this);
    }
    get currentTime() {
      return clock.now;
    }
    close = vi.fn(() => {
      this.state = "closed";
    });
    suspend = vi.fn(async () => {
      this.state = "suspended";
    });
    resume = vi.fn(async () => {
      this.state = "running";
    });
    createDynamicsCompressor = node;
    createGain = node;
    createBufferSource = () => {
      const source = {
        ...node(),
        buffer: "",
        loop: false,
        loopEnd: 0,
        playbackRate: { value: 1 },
        stop: vi.fn(),
        start: () => started.push({ url: source.buffer, loop: source.loop, end: source.loopEnd }),
      };
      return source;
    };
    decodeAudioData = async (bytes: unknown) => bytes;
  }
  const store = new Map(Object.entries(saved));
  const request = vi.fn(async (url: string) => ({ ok: true, arrayBuffer: async () => url }));
  vi.stubGlobal("document", page);
  vi.stubGlobal("navigator", { vibrate });
  vi.stubGlobal("AudioContext", FakeAudio);
  vi.stubGlobal("fetch", request);
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => store.set(key, value),
    removeItem: (key: string) => store.delete(key),
  });
  const audio = await import("../src/ui/audio.ts");
  const { play } = await import("../src/ui/sound.ts");
  /** Los sonidos que arrancan con estos avisos, sin el número de toma. */
  const heard = async (...cues: Cue[]) => {
    started.length = 0;
    play(cues);
    await settle();
    return started.filter(({ loop }) => !loop).map(({ url }) => clipIn(url));
  };
  return { ...audio, play, heard, page, vibrate, clock, started, contexts, store, request };
}
const settle = () => vi.advanceTimersByTimeAsync(0);
const clipIn = (url: string) => url.replace(/^.*\/|(-\d)?\.mp3.*$/g, "");

describe("tocar los sonidos", () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("cada volumen lleva su nombre", () => {
    const html = renderToStaticMarkup(createElement(SoundPanel, { onClose: () => undefined }));
    const labels = [...html.matchAll(/<label.*?<\/label>/g)].map(([label]) => label);
    expect(labels).toHaveLength(2);
    // Una etiqueta nombra al primer elemento de formulario que lleva dentro, y `output` lo es.
    for (const label of labels)
      expect(label.match(/<(input|output|button|meter)/)?.[1]).toBe("input");
  });

  it("sin audio, vibración ni almacenamiento no falla", async () => {
    vi.resetModules();
    vi.stubGlobal("document", { hidden: false });
    vi.stubGlobal("navigator", {});
    vi.stubGlobal("localStorage", undefined);
    const { setVolume, volumeNow } = await import("../src/ui/audio.ts");
    const { play } = await import("../src/ui/sound.ts");
    setVolume({ on: true, effects: 1, ambience: 1 });
    expect(volumeNow().effects).toBe(1);
    expect(() => play(["turn"])).not.toThrow();
  });

  it("el audio se pide con el primer toque, y el ambiente al entrar en la partida", async () => {
    const { wakeSound, setTension, request, started } = await browser();
    expect(request).not.toHaveBeenCalled();
    wakeSound();
    await settle();
    expect(request).toHaveBeenCalledTimes(files.length - Object.keys(LOOPS).length);
    request.mockClear();
    setTension(0);
    await settle();
    expect(request.mock.calls.map(([url]) => clipIn(url)).toSorted()).toEqual(["fire", "lava"]);
    expect(started.map(({ end }) => end).toSorted()).toEqual(
      [LOOPS.lava + LOOP_MARGIN, LOOPS.fire + LOOP_MARGIN].toSorted(),
    );
    // Lo que ya suena no vuelve a empezar.
    setTension(1);
    await settle();
    expect(started.map(({ url }) => clipIn(url)).toSorted()).toEqual([
      "drone",
      "fire",
      "lava",
      "pulse",
    ]);
  });

  it("volver a la página sin haber tocado nada no pide el audio", async () => {
    const { followPage, page, request, contexts } = await browser();
    for (const hidden of [true, false]) {
      page.hidden = hidden;
      followPage();
    }
    await settle();
    expect(contexts).toEqual([]);
    expect(request).not.toHaveBeenCalled();
  });

  it("apagado ni suena, ni vibra, ni descarga nada", async () => {
    const game = await browser({ "circular-hell:sonido": "no" });
    game.wakeSound();
    game.setTension(1);
    expect(await game.heard("turn")).toEqual([]);
    expect(game.contexts).toEqual([]);
    expect(game.request).not.toHaveBeenCalled();
    expect(game.vibrate).not.toHaveBeenCalled();
    game.setVolume({ ...game.volumeNow(), on: true });
    expect(await game.heard("turn")).toEqual(["turn"]);
    game.setVolume({ ...game.volumeNow(), on: false });
    expect(game.contexts).toMatchObject([{ state: "closed" }]);
    expect(await game.heard("turn")).toEqual([]);
  });

  it("los efectos y el ambiente tienen cada uno su volumen, y se recuerdan", async () => {
    const game = await browser({ "circular-hell:volumen": "0.3 0" });
    expect(game.volumeNow()).toEqual({ on: true, effects: 0.3, ambience: 0 });
    game.wakeSound();
    game.setTension(1);
    await settle();
    expect(game.started).toEqual([]);
    expect(await game.heard("turn")).toEqual(["turn"]);
    game.setVolume({ on: true, effects: 0, ambience: 0.5 });
    await settle();
    expect(game.started.filter(({ loop }) => loop)).toHaveLength(4);
    expect(game.store.get("circular-hell:volumen")).toBe("0 0.5");
  });

  it("un volumen guardado que no vale se cambia por el de siempre", async () => {
    const { volumeNow } = await browser({ "circular-hell:volumen": "7 nada" });
    expect(volumeNow()).toEqual({ on: true, effects: 0.8, ambience: 0.5 });
  });

  it("con la página oculta ni suena ni vibra, y al volver sigue", async () => {
    const game = await browser();
    game.wakeSound();
    game.page.hidden = true;
    game.followPage();
    expect(game.contexts).toMatchObject([{ state: "suspended" }]);
    expect(await game.heard("turn")).toEqual([]);
    expect(game.vibrate).not.toHaveBeenCalled();
    game.page.hidden = false;
    game.followPage();
    await settle();
    expect(await game.heard("turn")).toEqual(["turn"]);
  });

  it("lo de los rivales se calla si aún suena algo, y lo propio no", async () => {
    const { wakeSound, heard, clock } = await browser();
    wakeSound();
    expect(await heard("battleFar")).toEqual(["dice"]);
    expect(await heard("spinFar")).toEqual([]);
    expect(await heard("march")).toEqual(["march"]);
    clock.now = 3;
    expect(await heard("spinFar")).toEqual(["spin"]);
  });

  it("no repite la misma toma dos veces seguidas", async () => {
    const { wakeSound, play, started } = await browser();
    wakeSound();
    await settle();
    for (let i = 0; i < 30; i++) play(["card"]);
    await settle();
    expect(started).toHaveLength(30);
    for (let i = 1; i < 30; i++) expect(started[i].url).not.toBe(started[i - 1].url);
  });

  it("una grabación que no llega se vuelve a pedir, y una que llega tarde no suena", async () => {
    const { wakeSound, heard, request, clock } = await browser();
    request.mockResolvedValue({ ok: false, arrayBuffer: async () => "" });
    wakeSound();
    await settle();
    expect(await heard("turn")).toEqual([]);
    request.mockImplementation(async (url) => {
      clock.now += 5;
      return { ok: true, arrayBuffer: async () => url };
    });
    expect(await heard("turn")).toEqual([]);
    expect(await heard("turn")).toEqual(["turn"]);
  });

  it("al salir de la partida el ambiente se apaga, y en la revancha sigue sin cortarse", async () => {
    const { wakeSound, setTension, started } = await browser();
    wakeSound();
    setTension(0);
    await settle();
    setTension(null);
    setTension(0);
    await vi.advanceTimersByTimeAsync(5000);
    expect(started).toHaveLength(2);
    setTension(null);
    await vi.advanceTimersByTimeAsync(5000);
    setTension(0);
    await settle();
    expect(started).toHaveLength(4);
  });
});
