// El servidor en Cloudflare: reparte las salas y pone la red, el reloj y el disco a `room.ts`.
import { DurableObject } from "cloudflare:workers";
import { type Seed, STATE_VERSION } from "../engine/index.ts";
import { networkOf } from "./network.ts";
import {
  CLOSE_FLOOD,
  CLOSE_FULL,
  CLOSE_GONE,
  parseMessage,
  type ServerMessage,
} from "./protocol.ts";
import { admit, createRoom, disconnect, dueAt, handle, type Room, roomView, tick } from "./room.ts";

interface Env {
  ROOMS: DurableObjectNamespace<RoomObject>;
  /** Por minuto y conexión a Internet. Los números están en `wrangler.jsonc`. */
  CREATE_LIMIT: RateLimit;
  ENTER_LIMIT: RateLimit;
}

/** Sin letras ni cifras que se confundan. Con 12 hay más de 10^17 códigos. */
const ALPHABET = "abcdefghjkmnpqrstuvwxyz23456789";
const CODE_LENGTH = 12;
const MAX_SOCKETS = 16;
/** Cada cuántos mensajes se guarda la cuenta aunque no cambien nada, para no olvidarla al dormirse. */
const KEEP_COUNT = 20;
/** Cada cuánto se mira una sala sin nada pendiente, por si se quedó vacía sin avisar. */
const CHECKUP = 24 * 3600 * 1000;

const newSeed = () => [...crypto.getRandomValues(new Uint32Array(4))] as Seed;

/** Descarta los valores que harían unas letras más probables que otras. */
function newCode(): string {
  let code = "";
  while (code.length < CODE_LENGTH)
    for (const byte of crypto.getRandomValues(new Uint8Array(CODE_LENGTH)))
      if (byte < 248 && code.length < CODE_LENGTH) code += ALPHABET[byte % ALPHABET.length];
  return code;
}

export default {
  async fetch(request, env): Promise<Response> {
    const { pathname } = new URL(request.url);
    const from = { key: networkOf(request.headers.get("CF-Connecting-IP") ?? "") };
    if (pathname === "/api/rooms") {
      if (request.method !== "POST") return new Response(null, { status: 405 });
      if (!(await env.CREATE_LIMIT.limit(from)).success) return new Response(null, { status: 429 });
      const code = newCode();
      await env.ROOMS.getByName(code).create();
      return Response.json({ code }, { status: 201 });
    }
    const code = pathname.match(/^\/api\/rooms\/([a-z2-9]{12})$/)?.[1];
    if (!code) return new Response(null, { status: 404 });
    if (request.headers.get("Upgrade") !== "websocket") return new Response(null, { status: 426 });
    if (!(await env.ENTER_LIMIT.limit(from)).success) return new Response(null, { status: 429 });
    return env.ROOMS.getByName(code).fetch(request);
  },
} satisfies ExportedHandler<Env>;

/** Una sala. Se duerme entre mensajes: lo que tiene que durar está en el disco. */
export class RoomObject extends DurableObject<Env> {
  private room: Room | null = null;

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair("ping", "pong"));
    ctx.blockConcurrencyWhile(async () => {
      const room = (await ctx.storage.get<Room>("room")) ?? null;
      // Una partida de otra versión de las reglas no se puede seguir.
      if (room?.state && room.state.version !== STATE_VERSION)
        return ctx.storage.setAlarm(Date.now());
      this.room = room;
      // Si el servidor se reinició, las conexiones se cortaron sin avisar.
      for (const { key } of room?.seats ?? [])
        if (room && key && !this.isConnected(key)) disconnect(room, key, Date.now());
    });
  }

  async create(): Promise<void> {
    this.room ??= createRoom(Date.now());
    await this.save();
  }

  override async fetch(): Promise<Response> {
    const { 0: client, 1: server } = new WebSocketPair();
    const refusal = !this.room
      ? CLOSE_GONE
      : this.ctx.getWebSockets().length >= MAX_SOCKETS
        ? CLOSE_FULL
        : null;
    if (refusal) {
      server.accept();
      server.close(refusal);
    } else this.ctx.acceptWebSocket(server);
    return new Response(null, { status: 101, webSocket: client });
  }

  override async webSocketMessage(socket: WebSocket, text: string | ArrayBuffer): Promise<void> {
    if (!this.room) return socket.close(CLOSE_GONE);
    if (!admit(this.room, Date.now())) return socket.close(CLOSE_FLOOD);
    const changed = this.hear(this.room, socket, text);
    if (changed || this.room.traffic.count % KEEP_COUNT === 0) await this.save();
    if (changed) this.showAll();
  }

  /** Atiende un mensaje y dice si ha cambiado la sala. Si no, solo contesta a quien lo envía. */
  private hear(room: Room, socket: WebSocket, text: string | ArrayBuffer): boolean {
    const refuse = (reason: string) => {
      send(socket, { type: "error", reason });
      return false;
    };
    const message = parseMessage(text);
    if (!message) return refuse("Mensaje no válido.");
    // Una conexión es de un solo dispositivo.
    if (message.type === "hello" && !keyOf(socket)) socket.serializeAttachment(message.key);
    const key = keyOf(socket);
    if (!key) return refuse("Falta la presentación.");

    const before = JSON.stringify(room);
    const reason = handle(room, key, message, Date.now(), newSeed());
    if (reason) refuse(reason);
    if (JSON.stringify(room) !== before) return true;
    this.show(socket);
    return false;
  }

  override async webSocketClose(socket: WebSocket): Promise<void> {
    socket.close();
    await this.lose(socket);
  }

  override async webSocketError(socket: WebSocket): Promise<void> {
    await this.lose(socket);
  }

  override async alarm(): Promise<void> {
    if (!this.room) return this.forget();
    const result = tick(this.room, Date.now(), newSeed());
    if (result === "forgotten") return this.forget();
    await this.save();
    if (result === "changed") this.showAll();
  }

  private async lose(socket: WebSocket): Promise<void> {
    const key = keyOf(socket);
    if (!this.room || !key || this.isConnected(key, socket)) return;
    disconnect(this.room, key, Date.now());
    await this.save();
    this.showAll();
  }

  private isConnected(key: string, except?: WebSocket): boolean {
    return this.ctx
      .getWebSockets()
      .some(
        (socket) =>
          socket !== except && socket.readyState === WebSocket.OPEN && keyOf(socket) === key,
      );
  }

  private async save(): Promise<void> {
    if (!this.room) return;
    await Promise.all([
      this.ctx.storage.put("room", this.room),
      this.ctx.storage.setAlarm(dueAt(this.room) ?? Date.now() + CHECKUP),
    ]);
  }

  private async forget(): Promise<void> {
    this.room = null;
    for (const socket of this.ctx.getWebSockets()) socket.close(CLOSE_GONE);
    await this.ctx.storage.deleteAlarm();
    await this.ctx.storage.deleteAll();
  }

  private show(socket: WebSocket): void {
    const key = keyOf(socket);
    if (this.room && key && socket.readyState === WebSocket.OPEN)
      send(socket, { type: "room", room: roomView(this.room, key, Date.now()) });
  }

  private showAll(): void {
    for (const socket of this.ctx.getWebSockets()) this.show(socket);
  }
}

const keyOf = (socket: WebSocket) => socket.deserializeAttachment() as string | null;
const send = (socket: WebSocket, message: ServerMessage) => socket.send(JSON.stringify(message));
