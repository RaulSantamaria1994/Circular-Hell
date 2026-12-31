// Juega contra un servidor de salas en marcha y comprueba lo que solo se ve por la red.
// Uso: npm run online:check -- [dirección]. Sin dirección, la de `npm run online`.
import assert from "node:assert/strict";
import { chooseAction } from "../src/ai/ai.ts";
import { type Action, decider, FACTION_IDS, type GameView, pickerOf } from "../src/engine/index.ts";
import {
  CLOSE_FLOOD,
  CLOSE_GONE,
  type ClientMessage,
  type RoomView,
  type ServerMessage,
} from "../src/online/protocol.ts";
import { TRAFFIC } from "../src/online/room.ts";

const base = process.argv[2] ?? "http://localhost:8787";
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

class Client {
  room: RoomView | null = null;
  errors: string[] = [];
  received = 0;
  closed: number | null = null;
  autoplay = false;
  private played = -1;
  undone = 0;
  /** Batallas en las que se cae, a mitad, y vuelve. */
  drops = 0;
  dropped = 0;
  readonly code: string;
  readonly key: string;
  private socket: WebSocket;

  constructor(code: string, key: string = crypto.randomUUID()) {
    this.code = code;
    this.key = key;
    this.socket = this.connect();
  }

  private connect(): WebSocket {
    const socket = new WebSocket(`${base.replace(/^http/, "ws")}/api/rooms/${this.code}`);
    socket.onopen = () => this.send({ type: "hello", key: this.key });
    socket.onclose = ({ code: reason }) => {
      this.closed = reason;
    };
    socket.onmessage = ({ data }) => {
      const message = JSON.parse(data) as ServerMessage;
      this.received++;
      if (message.type === "error") this.errors.push(message.reason);
      else {
        this.room = message.room;
        if (this.autoplay) this.play();
      }
    };
    return socket;
  }

  /** Juega como la IA cuando le toca, una vez por jugada. */
  play() {
    const { room } = this;
    if (!room?.view || room.phase !== "playing" || room.you !== decider(room.view)) return;
    if (this.played === room.move) return;
    if (room.view.battle?.rounds.length === 1 && this.dropped < this.drops) {
      this.dropped++;
      this.autoplay = false;
      this.close();
      setTimeout(() => {
        this.autoplay = true;
        this.socket = this.connect();
      }, 500);
      return;
    }
    this.played = room.move;
    // De vez en cuando se arrepiente: la IA repite después la misma acción.
    if (room.undo && room.move % 5 === 0) {
      this.undone++;
      this.send({ type: "undo", move: room.move });
    } else this.send({ type: "act", move: room.move, action: this.choose(room.view, room.move) });
  }

  /** Una partida larga, a esta velocidad, pasaría del tope de mensajes: al final solo se acaba turno. */
  private choose(view: GameView, move: number): Action {
    const hurry = move > TRAFFIC.messages * 0.75 && !view.battle && pickerOf(view) === null;
    return hurry ? { type: "endTurn" } : chooseAction(view);
  }

  send = (message: ClientMessage) => this.raw(JSON.stringify(message));
  raw = (text: string) => this.socket.send(text);
  close = () => this.socket.close();

  async until(what: string, test: (room: RoomView) => boolean, seconds = 10) {
    const limit = Date.now() + seconds * 1000;
    while (!this.room || !test(this.room)) {
      assert(Date.now() < limit, `No ha pasado a tiempo: ${what}. ${this.errors}`);
      await wait(10);
    }
    return this.room;
  }
}

async function newRoom(): Promise<string> {
  const response = await fetch(`${base}/api/rooms`, { method: "POST" });
  assert.equal(response.status, 201);
  return ((await response.json()) as { code: string }).code;
}

async function closing(client: Client): Promise<number> {
  for (let i = 0; i < 1000; i++) {
    if (client.closed !== null) return client.closed;
    await wait(10);
  }
  throw new Error("El servidor no corta la conexión.");
}

/** Cuatro personas juegan una partida entera. */
async function wholeMatch() {
  const code = await newRoom();
  const clients = FACTION_IDS.map(() => new Client(code));
  await Promise.all(clients.map((client) => client.until("entrar", () => true)));
  clients.forEach((client, i) => {
    client.autoplay = true;
    client.drops = 2;
    client.send({ type: "sit", faction: FACTION_IDS[i], name: `Persona ${i + 1}` });
  });
  await clients[0].until("sentarse", (room) => room.seats.every((seat) => seat.name));
  clients[0].send({ type: "start" });
  const ends = await Promise.all(
    clients.map((client) => client.until("acabar", (room) => room.phase === "over", 50)),
  );
  assert.equal(new Set(ends.map((room) => room.view?.winner)).size, 1);
  assert.deepEqual(ends.map((room) => room.you).sort(), [0, 1, 2, 3]);

  // La revancha: uno sale, otro la pide y los que quedan siguen en su demonio.
  for (const client of clients) client.autoplay = false;
  clients[3].send({ type: "leave" });
  await clients[0].until("ver que sale", (room) => room.seats.some((seat) => !seat.online));
  clients[1].send({ type: "rematch" });
  const lobby = await clients[0].until("volver a la sala", (room) => room.phase === "lobby");
  assert.equal(lobby.view, null);
  assert.deepEqual(
    lobby.seats.flatMap(({ faction, name }) => (name ? [`${faction} ${name}`] : [])).sort(),
    [0, 1, 2].map((i) => `${FACTION_IDS[i]} Persona ${i + 1}`).sort(),
  );
  clients[0].send({ type: "start" });
  const again = await clients[2].until("empezar otra", (room) => room.phase === "playing");
  assert.equal(again.view?.round, 1);
  assert.equal(again.view?.winner, null);
  for (const client of clients) {
    assert.deepEqual(client.errors, []);
    client.close();
  }
  const undone = clients.reduce((sum, client) => sum + client.undone, 0);
  assert(undone > 0, "Nadie ha podido deshacer.");
  const dropped = clients.reduce((sum, client) => sum + client.dropped, 0);
  assert(dropped > 0, "Nadie se ha caído en mitad de una batalla.");
  return `partida entera y su revancha, ${dropped} caídas en mitad de una batalla, ${ends[0].move} acciones, ${undone} deshechas y ${ends[0].view?.round} rondas`;
}

/** Una persona se cae, vuelve, y alguien manda basura. */
async function comeAndGo() {
  const code = await newRoom();
  const ana = new Client(code);
  const bruno = new Client(code);
  await Promise.all([ana, bruno].map((client) => client.until("entrar", () => true)));
  ana.send({ type: "sit", faction: "baal", name: "Ana" });
  bruno.send({ type: "sit", faction: "mammon", name: "Bruno" });
  await ana.until("sentarse", (room) => room.seats.filter((seat) => seat.name).length === 2);

  bruno.raw("{");
  bruno.raw("x".repeat(100_000));
  bruno.raw(JSON.stringify({ type: "sit", faction: "baal", name: "Bruno" }));
  await wait(300);
  assert.equal(bruno.errors.length, 3);

  // Lo que no cambia nada solo lo contesta a quien lo envía.
  const [heard, answered] = [ana.received, bruno.received];
  for (let i = 0; i < 20; i++) bruno.send({ type: "back" });
  await wait(300);
  assert.equal(bruno.received - answered, 20);
  assert.equal(ana.received - heard, 0);

  bruno.autoplay = true;
  ana.send({ type: "start" });
  const picking = await ana.until("que Ana elija pecado", ({ view, you }) => {
    return view !== null && pickerOf(view) === you;
  });
  assert(picking.left && picking.left > 40_000 && picking.left <= 45_000);
  ana.play();
  // La IA lleva dos demonios: espera su ritmo hasta que le toca a Ana.
  const mine = (room: RoomView) =>
    room.view !== null && pickerOf(room.view) === null && decider(room.view) === room.you;
  const before = await ana.until("turno de Ana", mine, 40);
  assert(before.left && before.left > 170_000);

  ana.close();
  await bruno.until("ver que se va", (room) => room.seats.some((s) => s.name && !s.online));
  const again = new Client(code, ana.key);
  const after = await again.until("volver", (room) => room.view !== null);
  assert.equal(after.you, before.you);
  assert.equal(after.move, before.move);
  assert.deepEqual(after.view, before.view);

  const stranger = new Client(code);
  const seen = await stranger.until("mirar", () => true);
  assert.equal(seen.view, null);
  assert(!JSON.stringify([seen, after, bruno.room]).includes(ana.key));
  for (const client of [again, bruno, stranger]) client.close();
  return "irse, volver y mensajes rotos";
}

async function wrongDoors() {
  const lost = new Client("a".repeat(12));
  assert.equal(await closing(lost), CLOSE_GONE);
  const code = await newRoom();
  const status = async (path: string, method = "GET") =>
    (await fetch(base + path, { method })).status;
  assert.equal(await status("/api/rooms"), 405);
  assert.equal(await status(`/api/rooms/${code}`), 426);
  assert.equal(await status("/api/rooms/NO"), 404);
  assert.equal(await status("/"), 200);
  return "salas que no existen y direcciones equivocadas";
}

async function flood() {
  const [noisy, calm] = await newRoom().then((code) => [new Client(code), new Client(code)]);
  await Promise.all([noisy, calm].map((client) => client.until("entrar", () => true)));
  // Con una pausa en medio, la sala se duerme y tiene que recordar la cuenta.
  for (let i = 0; i < TRAFFIC.messages - 20; i++) noisy.send({ type: "back" });
  await wait(15_000);
  assert.equal(noisy.closed, null);
  for (let i = 0; i < 40; i++) noisy.send({ type: "back" });
  assert.equal(await closing(noisy), CLOSE_FLOOD);
  assert.equal(calm.closed, null);
  calm.close();
  return "demasiados mensajes";
}

for (const line of await Promise.all([wholeMatch(), comeAndGo(), wrongDoors(), flood()]))
  console.log(`Bien: ${line}.`);
process.exit(0);
