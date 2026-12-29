import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CLOSE_GONE, type RoomView } from "../src/online/protocol.ts";
import { clockText } from "../src/ui/Clock.tsx";
import { codeOf, connect, createRoom, hashOf, retryDelay } from "../src/ui/connection.ts";
import { seatText } from "../src/ui/useRoom.ts";

const CODE = "abcdefgh2345";

it("el enlace lleva el código y solo se acepta uno bien escrito", () => {
  expect(codeOf(hashOf(CODE))).toBe(CODE);
  for (const hash of ["", "#sala=", "#sala=ABC", `#sala=${CODE}9`, "#sala=../../otra1", `#${CODE}`])
    expect(codeOf(hash)).toBeNull();
});

it("cada intento espera más, hasta diez segundos, y nunca cero", () => {
  expect(retryDelay(0, 0)).toBe(250);
  expect(retryDelay(3, 1)).toBe(4000);
  expect(retryDelay(50, 1)).toBe(10_000);
});

it("el reloj no enseña tiempo negativo ni se adelanta", () => {
  expect(clockText(180_000)).toBe("3:00");
  expect(clockText(9_001)).toBe("0:10");
  expect(clockText(-500)).toBe("0:00");
});

it("dice quién lleva cada demonio y si está", () => {
  const seat = {
    faction: "baal",
    name: "Ana",
    online: true,
    away: false,
    returning: false,
  } as const;
  expect(seatText({ ...seat, name: null })).toEqual(["IA"]);
  expect(seatText(seat)).toEqual(["Ana"]);
  expect(seatText({ ...seat, online: false })).toEqual(["Ana", "sin conexión"]);
  expect(seatText({ ...seat, online: false, away: true })).toEqual(["Ana", "juega la IA"]);
});

it("al crear una sala distingue el límite de un fallo", async () => {
  const answer = vi.fn<() => Promise<Response>>();
  vi.stubGlobal("fetch", answer);
  answer.mockResolvedValueOnce(Response.json({ code: CODE }, { status: 201 }));
  expect(await createRoom()).toEqual({ code: CODE });
  answer.mockResolvedValueOnce(new Response(null, { status: 429 }));
  expect(await createRoom()).toEqual({ problem: expect.stringMatching(/Espera un minuto/) });
  answer.mockResolvedValueOnce(new Response(null, { status: 500 }));
  expect(await createRoom()).toEqual({ problem: expect.stringMatching(/Comprueba la conexión/) });
  answer.mockRejectedValueOnce(new TypeError("fetch failed"));
  expect(await createRoom()).toEqual({ problem: expect.stringMatching(/Comprueba la conexión/) });
  vi.unstubAllGlobals();
});

describe("la conexión", () => {
  class FakeSocket {
    static CONNECTING = 0;
    static OPEN = 1;
    static all: FakeSocket[] = [];
    readyState = 0;
    sent: string[] = [];
    onopen: (() => void) | null = null;
    onmessage: ((event: { data: string }) => void) | null = null;
    onclose: ((event: { code: number }) => void) | null = null;
    url: string;
    constructor(url: string) {
      this.url = url;
      FakeSocket.all.push(this);
    }
    send = (text: string) => this.sent.push(text);
    close = vi.fn(() => {
      this.readyState = 3;
    });
    open() {
      this.readyState = 1;
      this.onopen?.();
    }
    say = (data: object | string) =>
      this.onmessage?.({ data: typeof data === "string" ? data : JSON.stringify(data) });
    cut(code = 1006) {
      this.readyState = 3;
      this.onclose?.({ code });
    }
  }
  const page = Object.assign(new EventTarget(), { hidden: false });
  const on = { room: vi.fn(), error: vi.fn(), link: vi.fn() };
  const last = () => FakeSocket.all.at(-1) as FakeSocket;
  const links = () => on.link.mock.calls.map(([link]) => link);
  const ROOM = { type: "room", room: { move: 0 } as RoomView };

  beforeEach(() => {
    vi.useFakeTimers();
    FakeSocket.all = [];
    page.hidden = false;
    vi.stubGlobal("WebSocket", FakeSocket);
    vi.stubGlobal("document", page);
    vi.stubGlobal("window", new EventTarget());
    vi.stubGlobal("location", { origin: "https://juego.example" });
    for (const spy of Object.values(on)) spy.mockClear();
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("se presenta al entrar y no da por buena la conexión hasta ver la sala", () => {
    const connection = connect(CODE, "clave", on);
    expect(last().url).toBe(`wss://juego.example/api/rooms/${CODE}`);
    expect(connection.send({ type: "start" })).toBe(false);
    last().open();
    expect(last().sent).toEqual([JSON.stringify({ type: "hello", key: "clave" })]);
    expect(links()).toEqual(["connecting"]);
    last().say(ROOM);
    expect(links()).toEqual(["connecting", "open"]);
    expect(on.room).toHaveBeenCalledWith(ROOM.room);
    expect(connection.send({ type: "start" })).toBe(true);
    connection.close();
  });

  it("si se corta, vuelve a entrar y se presenta otra vez", () => {
    const connection = connect(CODE, "clave", on);
    last().open();
    last().say(ROOM);
    last().cut();
    expect(links().at(-1)).toBe("lost");
    vi.advanceTimersByTime(1000);
    expect(FakeSocket.all).toHaveLength(2);
    last().open();
    expect(last().sent).toHaveLength(1);
    connection.close();
    vi.advanceTimersByTime(60_000);
    expect(FakeSocket.all).toHaveLength(2);
  });

  it("salir mientras espera para reconectar no vuelve a entrar", () => {
    const connection = connect(CODE, "clave", on);
    last().cut();
    connection.close();
    vi.advanceTimersByTime(60_000);
    expect(FakeSocket.all).toHaveLength(1);
  });

  it("una sala borrada no se reintenta", () => {
    connect(CODE, "clave", on);
    last().cut(CLOSE_GONE);
    expect(links().at(-1)).toBe("gone");
    vi.advanceTimersByTime(60_000);
    page.dispatchEvent(new Event("visibilitychange"));
    expect(FakeSocket.all).toHaveLength(1);
  });

  it("nota que la conexión ha muerto aunque nadie avise", () => {
    const connection = connect(CODE, "clave", on);
    last().open();
    last().say(ROOM);
    vi.advanceTimersByTime(20_000);
    expect(last().sent.at(-1)).toBe("ping");
    last().say("pong");
    vi.advanceTimersByTime(19_000);
    expect(FakeSocket.all).toHaveLength(1);
    vi.advanceTimersByTime(7_000);
    expect(FakeSocket.all).toHaveLength(2);
    expect(FakeSocket.all[0].close).toHaveBeenCalled();
    connection.close();
  });

  it("un intento que se queda a medias se abandona y empieza otro", () => {
    const connection = connect(CODE, "clave", on);
    vi.advanceTimersByTime(9_000);
    expect(FakeSocket.all).toHaveLength(1);
    vi.advanceTimersByTime(1_000);
    expect(FakeSocket.all).toHaveLength(2);
    expect(FakeSocket.all[0].close).toHaveBeenCalled();
    expect(links().at(-1)).toBe("lost");
    last().open();
    last().say(ROOM);
    vi.advanceTimersByTime(12_000);
    expect(FakeSocket.all).toHaveLength(2);
    expect(links().at(-1)).toBe("open");
    connection.close();
  });

  it("al volver a la pantalla no espera al siguiente intento", () => {
    const connection = connect(CODE, "clave", on);
    for (let i = 0; i < 6; i++) {
      last().cut();
      vi.advanceTimersByTime(10_000);
    }
    last().cut();
    const before = FakeSocket.all.length;
    page.dispatchEvent(new Event("visibilitychange"));
    expect(FakeSocket.all).toHaveLength(before + 1);
    page.dispatchEvent(new Event("visibilitychange"));
    expect(FakeSocket.all).toHaveLength(before + 1);
    connection.close();
  });
});
