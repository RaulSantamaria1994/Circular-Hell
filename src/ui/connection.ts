import {
  CLOSE_FULL,
  CLOSE_GONE,
  type ClientMessage,
  type RoomView,
  type ServerMessage,
} from "../online/protocol.ts";

/** `gone` y `full` son definitivos: la sala no existe o no cabe nadie más. */
export type Link = "connecting" | "open" | "lost" | "gone" | "full";

/** Cada cuánto se comprueba que la conexión sigue viva, y cuánto se espera la respuesta. */
const PING_EVERY = 20_000;
const PING_WAIT = 5_000;
/** Cuánto se espera a que un intento de entrar enseñe la sala. */
const OPEN_WAIT = 10_000;

const ROOM_HASH = /^#sala=([a-z2-9]{12})$/;
/** El código de la sala va detrás de «#», que el navegador no envía a ningún servidor. */
export const codeOf = (hash: string): string | null => hash.match(ROOM_HASH)?.[1] ?? null;
export const hashOf = (code: string) => `#sala=${code}`;

/** Espera antes de cada intento: crece hasta 10 segundos y no es igual en todos los dispositivos. */
export const retryDelay = (attempt: number, random: number) =>
  Math.min(10_000, 500 * 2 ** attempt) * (0.5 + random / 2);

/** Crea una sala en el servidor. Devuelve su código, o por qué no se ha podido. */
export async function createRoom(): Promise<{ code: string } | { problem: string }> {
  try {
    const response = await fetch("/api/rooms", { method: "POST" });
    if (response.status === 429)
      return { problem: "Se han creado muchas salas seguidas. Espera un minuto." };
    if (response.ok) return (await response.json()) as { code: string };
  } catch {
    // Sin red: se cuenta igual que un servidor que falla.
  }
  return { problem: "No se ha podido crear la sala. Comprueba la conexión y vuelve a intentarlo." };
}

export interface Connection {
  /** Devuelve `false` si ahora no hay conexión: el mensaje no se guarda para después. */
  send: (message: ClientMessage) => boolean;
  close: () => void;
}

/** Mantiene la conexión con una sala: se presenta, vigila que siga viva y vuelve a entrar si se corta. */
export function connect(
  code: string,
  key: string,
  on: {
    room: (room: RoomView) => void;
    error: (reason: string) => void;
    link: (link: Link) => void;
  },
): Connection {
  const url = `${location.origin.replace(/^http/, "ws")}/api/rooms/${code}`;
  let socket: WebSocket | null = null;
  let attempt = 0;
  let heardAt = 0;
  let retry: ReturnType<typeof setTimeout> | undefined;
  let overdue: ReturnType<typeof setTimeout> | undefined;
  let stuck: ReturnType<typeof setTimeout> | undefined;
  let finished = false;

  const isOpen = () => socket?.readyState === WebSocket.OPEN;

  /** Suelta la conexión actual sin atender a lo que aún llegue por ella. */
  const drop = () => {
    clearTimeout(retry);
    clearTimeout(overdue);
    clearTimeout(stuck);
    if (!socket) return;
    socket.onopen = socket.onmessage = socket.onclose = null;
    socket.close();
    socket = null;
  };

  const open = () => {
    drop();
    const current = new WebSocket(url);
    socket = current;
    // Con cobertura pero sin datos, un intento puede quedarse a medias sin dar error.
    stuck = setTimeout(() => {
      on.link("lost");
      open();
    }, OPEN_WAIT);
    current.onopen = () => current.send(JSON.stringify({ type: "hello", key }));
    current.onmessage = ({ data }) => {
      heardAt = Date.now();
      if (data === "pong") return;
      const message = JSON.parse(data) as ServerMessage;
      if (message.type === "error") on.error(message.reason);
      else {
        attempt = 0;
        clearTimeout(stuck);
        on.link("open");
        on.room(message.room);
      }
    };
    current.onclose = ({ code: reason }) => {
      if (reason === CLOSE_GONE || reason === CLOSE_FULL) {
        close();
        on.link(reason === CLOSE_GONE ? "gone" : "full");
        return;
      }
      drop();
      on.link("lost");
      retry = setTimeout(open, retryDelay(attempt++, Math.random()));
    };
  };

  /** Un móvil que se duerme o cambia de red pierde la conexión sin enterarse. */
  const check = () => {
    if (!isOpen()) return;
    const asked = Date.now();
    socket?.send("ping");
    clearTimeout(overdue);
    overdue = setTimeout(() => {
      if (heardAt >= asked) return;
      on.link("lost");
      open();
    }, PING_WAIT);
  };
  const wake = () => {
    if (finished || document.hidden) return;
    if (isOpen()) check();
    else if (socket?.readyState !== WebSocket.CONNECTING) open();
  };

  const heartbeat = setInterval(check, PING_EVERY);
  document.addEventListener("visibilitychange", wake);
  window.addEventListener("online", wake);

  function close() {
    finished = true;
    clearInterval(heartbeat);
    document.removeEventListener("visibilitychange", wake);
    window.removeEventListener("online", wake);
    drop();
  }

  on.link("connecting");
  open();
  return {
    send: (message) => {
      if (!isOpen()) return false;
      socket?.send(JSON.stringify(message));
      return true;
    },
    close,
  };
}
