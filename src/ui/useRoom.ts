import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { type Action, decider, type GameView, pickerOf, sideOf } from "../engine/index.ts";
import type { ClientMessage, RoomView, SeatView } from "../online/protocol.ts";
import { type Connection, connect, type Link } from "./connection.ts";
import { play } from "./sound.ts";
import { deviceKey } from "./storage.ts";
import { type MatchControls, useNews } from "./useMatch.ts";

/** Con cuánto tiempo por delante suena el aviso de que se acaba. */
const HURRY = 15_000;

export interface OnlineRoom {
  /** Lo último que ha dicho el servidor, o `null` si aún no ha contestado. */
  room: RoomView | null;
  link: Link;
  error: string | null;
  /** Cuándo se le acaba el tiempo a quien decide, en el reloj de este dispositivo. */
  until: number | null;
  /** El final de la partida anterior, mientras no se pida la revancha y otro ya la haya pedido. */
  ended: RoomView | null;
  /** Cuántas revanchas han empezado. */
  games: number;
  /** Devuelve `false` si no hay conexión: el mensaje se pierde. */
  send: (message: ClientMessage) => boolean;
  rematch: () => void;
}

type Seen = Pick<OnlineRoom, "ended" | "games">;

/** Lo que queda de una partida acabada: quien lee su final no lo pierde porque otro quiera revancha. */
export function follow(
  { room: last, ended, games }: Seen & Pick<OnlineRoom, "room">,
  room: RoomView,
): Seen {
  if (room.phase === "over") return { ended: room.view && room, games };
  if (room.phase === "lobby") return { ended, games };
  // Sin conexión se puede perder el final entero: la cuenta de jugadas ha vuelto a empezar.
  const another = ended !== null || (last?.phase === "playing" && room.move < last.move);
  return { ended: null, games: another ? games + 1 : games };
}

export function useRoom(code: string): OnlineRoom {
  const [link, setLink] = useState<Link>("connecting");
  const [error, setError] = useState<string | null>(null);
  const [{ room, until, ended, games }, setRoom] = useState<
    Pick<OnlineRoom, "room" | "until"> & Seen
  >({ room: null, until: null, ended: null, games: 0 });
  /** Quien ya ha pedido la revancha pasa a la sala en cuanto vuelve a abrirse. */
  const [again, setAgain] = useState(false);
  const connection = useRef<Connection | null>(null);

  useEffect(() => {
    let move = 0;
    const current = connect(code, deviceKey(), {
      link: setLink,
      error: setError,
      room: (next) => {
        // Lo que salió mal en una jugada deja de importar en la siguiente.
        if (next.move !== move) setError(null);
        move = next.move;
        const until = next.left === null ? null : Date.now() + next.left;
        setRoom((seen) => ({ room: next, until, ...follow(seen, next) }));
        if (next.phase === "playing") setAgain(false);
      },
    });
    connection.current = current;
    return () => current.close();
  }, [code]);

  const send = useCallback((message: ClientMessage) => {
    const sent = connection.current?.send(message) ?? false;
    setError(sent ? null : "Sin conexión. Espera un momento.");
    return sent;
  }, []);

  return {
    room,
    link,
    error,
    until,
    ended: room?.phase === "lobby" && !again ? ended : null,
    games,
    send,
    rematch: () => {
      setAgain(true);
      send({ type: "rematch" });
    },
  };
}

/** Lo que dice la partida de quién lleva un demonio, y de si está. */
export const seatText = ({ name, online, away }: SeatView): [who: string, state?: string] => {
  if (name === null) return ["IA"];
  if (away) return [name, "juega la IA"];
  return online ? [name] : [name, "sin conexión"];
};

/** Lleva una partida que está en el servidor: envía acciones y recibe vistas. */
export function useOnlineMatch(
  { room, link, error, until, ended, send }: OnlineRoom & { room: RoomView },
  view: GameView,
): MatchControls {
  const { seats, skill, move } = room;
  const you = view.viewer;
  const turnOf = decider(view);
  const over = view.winner !== null;
  const { away, returning } = seats[you];
  const myTurn = !over && turnOf === you && !away;

  const mine = useMemo(() => seats.map((_, id) => id === you), [seats, you]);
  const [battle, closeBattle] = useNews(view.events, mine, you, move === 0);

  const fighting = !over && !away && sideOf(view, you) !== null;
  const attacked = myTurn && view.battle?.rounds.length === 0 && you !== view.active;
  useEffect(() => {
    if (attacked) play(["attacked"]);
  }, [attacked]);

  useEffect(() => {
    if (!myTurn || until === null) return;
    const wait = until - HURRY - Date.now();
    if (wait < 0) return;
    const timer = setTimeout(() => play(["hurry"]), wait);
    return () => clearTimeout(timer);
  }, [myTurn, until]);

  useEffect(() => {
    if (!myTurn) return;
    const { title } = document;
    document.title = `Tu turno. ${title}`;
    return () => {
      document.title = title;
    };
  }, [myTurn]);
  useAwakeScreen(!over);

  // Tocar dos veces no envía dos acciones: hay que esperar a la respuesta.
  const sent = useRef<RoomView | null>(null);
  const once = (message: ClientMessage) => {
    if (sent.current === room) return;
    sent.current = room;
    send(message);
  };

  return {
    view,
    humans: seats.map((seat) => seat.name !== null),
    skill,
    turnOf,
    over,
    handoff: null,
    // El reloj corre: lo que toca decidir va antes que leer el resultado de una batalla.
    battle: fighting || (myTurn && pickerOf(view) !== null) ? null : battle,
    error,
    myTurn,
    fighting,
    whole: false,
    gathered: false,
    takeDevice: () => undefined,
    closeBattle,
    dispatch: (action: Action) => once({ type: "act", move, action }),
    undo: myTurn && room.undo ? () => once({ type: "undo", move }) : null,
    guide: undefined,
    read: () => undefined,
    stopGuide: () => undefined,
    online: {
      seats,
      until,
      away,
      returning,
      lost: link !== "open",
      awaited: ended !== null,
      back: () => send({ type: "back" }),
    },
  };
}

/** Los turnos de los demás son largos, y un móvil dormido pierde la conexión. */
function useAwakeScreen(needed: boolean): void {
  useEffect(() => {
    if (!needed) return;
    let lock: WakeLockSentinel | undefined;
    let done = false;
    const request = async () => {
      if (document.hidden) return;
      try {
        lock = await navigator.wakeLock?.request("screen");
        if (done) lock?.release();
      } catch {
        // Sin batería o sin permiso, la pantalla se apaga como siempre.
      }
    };
    request();
    document.addEventListener("visibilitychange", request);
    return () => {
      done = true;
      document.removeEventListener("visibilitychange", request);
      lock?.release();
    };
  }, [needed]);
}
