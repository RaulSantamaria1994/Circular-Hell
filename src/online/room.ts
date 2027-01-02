// Las reglas de una sala. No conoce la red ni el servidor: recibe la hora y el azar como datos, y
// cambia la sala que le pasan.
import { chooseAction } from "../ai/ai.ts";
import type { Skill } from "../ai/skill.ts";
import {
  type Action,
  applyAction,
  createGame,
  decider,
  FACTION_IDS,
  type FactionId,
  type GameState,
  isArriving,
  type PlayerId,
  pickerOf,
  remember,
  type Seed,
  undo,
  viewFor,
} from "../engine/index.ts";
import { shuffle } from "../engine/rng.ts";
import type { ClientMessage, RoomView } from "./protocol.ts";

const SECOND = 1000;
/** Milisegundos de cada espera. */
export const TIMES = {
  turn: 180 * SECOND,
  /** Para elegir pecado al empezar la ronda. */
  pick: 45 * SECOND,
  /** Para elegir táctica en cada ronda cuando te atacan. */
  defense: 45 * SECOND,
  /** Lo que se espera a quien se desconecta cuando le toca. */
  grace: 20 * SECOND,
  /** Mínimo para quien vuelve en mitad de su turno. Se da una vez por turno. */
  comeback: 30 * SECOND,
  /** Entre dos acciones de la IA, para poder seguirlas. */
  ai: 750,
  /**
   * Lo que tarda en elegir táctica: hasta que acaba la ronda no hay nada que seguir. La primera
   * espera lo mismo que una acción, porque las tropas están llegando.
   */
  aiTactic: 200,
  /** Sin nadie dentro, la sala se borra. */
  forget: 7 * 24 * 3600 * SECOND,
};

/** Mensajes que admite una sala. Una partida entera gasta unos 450, y suele durar más de una hora. */
export const TRAFFIC = { window: 600 * SECOND, messages: 600 };

interface Seat {
  faction: FactionId;
  /** Clave del dispositivo, o `null` si el demonio lo lleva la IA. No sale nunca del servidor. */
  key: string | null;
  name: string;
  /** Cuándo se desconectó, o `null` si está conectado. */
  leftAt: number | null;
  /** Se fue o agotó su tiempo: juega la IA hasta que vuelva. */
  away: boolean;
  /** Ha vuelto sin margen: recupera el mando cuando acabe este turno. */
  returning: boolean;
  /** Ha salido desde el final: si hay revancha, deja libre el demonio. Falta en las salas antiguas. */
  left?: boolean;
}

export interface Room {
  skill: Skill;
  seats: Seat[];
  state: GameState | null;
  /** Los estados a los que puede volver quien juega. Falta en las salas de antes de que se pudiera. */
  past?: GameState[];
  /** Cuenta las acciones aplicadas y las deshechas. */
  move: number;
  movedAt: number;
  /** Cuándo se le acaba el tiempo a quien decide. */
  deadline: number;
  /** Lo que le quedaba al turno cuando se paró para que otro se defienda. */
  turnLeft: number | null;
  /** Asientos que ya han gastado en este turno el margen de quien vuelve. */
  extended: number[];
  /** El demonio que ha llevado cada clave en esta partida: no se puede mirar la mano de otro. */
  owners: { key: string; faction: FactionId }[];
  /** Desde cuándo no hay nadie sentado y conectado, o `null` si hay alguien. */
  emptySince: number | null;
  /** Mensajes recibidos desde que empezó a contar. */
  traffic: { since: number; count: number };
}

export const createRoom = (now: number): Room => ({
  skill: "normal",
  seats: FACTION_IDS.map((faction) => emptySeat(faction)),
  state: null,
  move: 0,
  movedAt: now,
  deadline: now,
  turnLeft: null,
  extended: [],
  owners: [],
  emptySince: now,
  traffic: { since: now, count: 0 },
});

const emptySeat = (faction: FactionId): Seat => ({
  faction,
  key: null,
  name: "",
  leftAt: null,
  away: false,
  returning: false,
  left: false,
});

const seatOf = (room: Room, key: string) => room.seats.find((seat) => seat.key === key);
const isHere = (seat: Seat) => seat.key !== null && seat.leftAt === null;
const byAi = (seat: Seat) => seat.key === null || seat.away;
const phaseOf = ({ state }: Room): RoomView["phase"] => {
  if (!state) return "lobby";
  return state.winner === null ? "playing" : "over";
};

/** Cuenta un mensaje y dice si la sala lo admite. */
export function admit({ traffic }: Room, now: number): boolean {
  if (now - traffic.since >= TRAFFIC.window) Object.assign(traffic, { since: now, count: 0 });
  traffic.count++;
  return traffic.count <= TRAFFIC.messages;
}

/**
 * Aplica lo que pide una persona. Devuelve por qué no se puede, o `null` si se ha hecho. La semilla
 * tiene que ser nueva cada vez: de ella salen el reparto y los dados.
 */
export function handle(
  room: Room,
  key: string,
  message: ClientMessage,
  now: number,
  seed: Seed,
): string | null {
  const seat = seatOf(room, key);
  const phase = phaseOf(room);
  switch (message.type) {
    case "hello":
    case "back":
      if (seat) comeBack(room, seat, now);
      return null;
    case "sit": {
      const wanted = room.seats.find((other) => other.faction === message.faction);
      if (!wanted || phase === "over") return "La partida ha terminado.";
      if (wanted.key !== null && wanted !== seat) return "Ese demonio ya tiene dueño.";
      if (phase === "playing") {
        const owner = room.owners.find((other) => other.key === key);
        if (owner && owner.faction !== wanted.faction)
          return "En esta partida llevas otro demonio.";
        if (!owner) room.owners.push({ key, faction: wanted.faction });
      }
      if (seat && wanted !== seat) Object.assign(seat, emptySeat(seat.faction));
      // Quien releva a la IA en mitad de un turno tiene al menos el tiempo de quien vuelve.
      if (wanted.key === null) wanted.away = true;
      wanted.key = key;
      wanted.name = message.name;
      comeBack(room, wanted, now);
      return null;
    }
    case "leave":
      if (!seat) return null;
      if (phase === "over") {
        // Su nombre sigue en el final de los demás. Si hay revancha, deja libre el demonio.
        seat.left = true;
        seat.leftAt ??= now;
        checkEmpty(room, now);
        return null;
      }
      if (room.state && room.seats[decider(room.state)] === seat && !seat.away) room.movedAt = now;
      // Quien ocupe el asiento no deshace lo de quien se va.
      if (room.state && room.seats[room.state.active] === seat) room.past = [];
      Object.assign(seat, emptySeat(seat.faction));
      checkEmpty(room, now);
      return null;
    case "skill":
      if (!seat || phase !== "lobby") return "El nivel se elige antes de empezar.";
      room.skill = message.skill;
      return null;
    case "start": {
      if (!seat) return "Elige antes un demonio.";
      if (phase !== "lobby") return "La partida ya ha empezado.";
      const random = { rng: seed };
      const factions = shuffle(random, FACTION_IDS);
      room.seats.sort((a, b) => factions.indexOf(a.faction) - factions.indexOf(b.faction));
      room.state = createGame({ seed: random.rng, factions });
      for (const { key, faction } of room.seats) if (key) room.owners.push({ key, faction });
      room.movedAt = now;
      room.deadline = now + TIMES.pick;
      // Una sala creada con una versión anterior no trae este dato.
      room.turnLeft = null;
      return null;
    }
    case "rematch":
      // Otra persona se ha adelantado.
      if (phase === "lobby") return null;
      if (!seat) return "No juegas en esta partida.";
      if (phase === "playing") return "La partida no ha terminado.";
      // Puede haber salido en otra pestaña.
      comeBack(room, seat, now);
      reopen(room, now);
      return null;
    case "act": {
      if (!room.state || !seat) return "No juegas en esta partida.";
      if (room.seats[decider(room.state)] !== seat) return "No es tu turno.";
      if (message.move !== room.move) return "La partida ya había avanzado.";
      const problem = apply(room, message.action, now, seed);
      if (problem === null) comeBack(room, seat, now);
      return problem;
    }
    case "undo": {
      if (!room.state || !seat) return "No juegas en esta partida.";
      if (room.seats[decider(room.state)] !== seat) return "No es tu turno.";
      if (message.move !== room.move) return "La partida ya había avanzado.";
      const to = room.past?.pop();
      if (!to) return "Ya no se puede deshacer.";
      room.state = undo(room.state, to);
      room.move++;
      room.movedAt = now;
      comeBack(room, seat, now);
      return null;
    }
  }
}

/** Vuelve a la sala de espera. Conserva a cada persona en su demonio, salvo a quien ha salido desde el final. */
function reopen(room: Room, now: number): void {
  for (const seat of room.seats) {
    if (seat.left) Object.assign(seat, emptySeat(seat.faction));
    seat.away = false;
    seat.returning = false;
  }
  Object.assign(room, {
    state: null,
    past: [],
    move: 0,
    movedAt: now,
    deadline: now,
    turnLeft: null,
    extended: [],
    owners: [],
  } satisfies Partial<Room>);
}

/** Se ha cerrado la última conexión de este dispositivo. */
export function disconnect(room: Room, key: string, now: number): void {
  const seat = seatOf(room, key);
  if (!seat || seat.leftAt !== null) return;
  seat.leftAt = now;
  seat.returning = false;
  checkEmpty(room, now);
}

/** Cuándo hay que volver a llamar a `tick`, o `null` si basta con esperar mensajes. */
export function dueAt(room: Room): number | null {
  if (room.emptySince !== null) return room.emptySince + TIMES.forget;
  if (!room.state || room.state.winner !== null) return null;
  const seat = room.seats[decider(room.state)];
  const { battle } = room.state;
  if (byAi(seat)) return room.movedAt + (battle && !isArriving(battle) ? TIMES.aiTactic : TIMES.ai);
  return seat.leftAt === null ? room.deadline : Math.min(room.deadline, seat.leftAt + TIMES.grace);
}

/** Hace lo que toca por la hora: mover la IA, quitar el mando a quien no está o dar la sala por perdida. */
export function tick(room: Room, now: number, seed: Seed): "nothing" | "changed" | "forgotten" {
  const due = dueAt(room);
  if (due === null || now < due) return "nothing";
  if (room.emptySince !== null) return "forgotten";
  const state = room.state as GameState;
  const player = decider(state);
  const seat = room.seats[player];
  if (byAi(seat)) {
    apply(room, chooseAction(viewFor(state, player), room.skill), now, seed);
    // Quien vuelva no deshace lo que ha jugado la IA.
    room.past = [];
  } else {
    seat.away = true;
    room.movedAt = now;
  }
  return "changed";
}

/** Lo que se envía a este dispositivo. */
export function roomView(room: Room, key: string, now: number): RoomView {
  const { state, seats, skill, move } = room;
  const index = seats.findIndex((seat) => seat.key === key);
  const you = index < 0 ? null : (index as PlayerId);
  const waiting = state && state.winner === null && !byAi(seats[decider(state)]);
  return {
    phase: phaseOf(room),
    skill,
    seats: seats.map((seat) => ({
      faction: seat.faction,
      name: seat.key === null ? null : seat.name,
      online: isHere(seat),
      away: seat.away,
      returning: seat.returning,
    })),
    you,
    move,
    undo: you !== null && you === state?.active && !!room.past?.length,
    left: waiting ? Math.max(0, room.deadline - now) : null,
    view: state && you !== null ? viewFor(state, you) : null,
  };
}

function apply(room: Room, action: Action, now: number, seed: Seed): string | null {
  // Azar nuevo en cada acción: lo que ya ha salido no dice nada de lo que saldrá.
  const before = { ...(room.state as GameState), rng: seed };
  const result = applyAction(before, action);
  if (!result.ok) return result.reason;
  const { state } = result;
  room.past = remember(room.past ?? [], before, state);
  room.state = state;
  room.move++;
  room.movedAt = now;

  const picking = pickerOf(state) !== null;
  const defending = state.battle !== null && decider(state) !== state.active;
  if (picking || pickerOf(before) !== null || state.active !== before.active) {
    room.deadline = now + (picking ? TIMES.pick : TIMES.turn);
    room.turnLeft = null;
    room.extended = [];
    for (const seat of room.seats) {
      if (seat.returning) seat.away = false;
      seat.returning = false;
    }
  } else if (defending) {
    room.turnLeft ??= room.deadline - now;
    room.deadline = now + TIMES.defense;
  } else if (room.turnLeft !== null) {
    room.deadline = now + room.turnLeft;
    room.turnLeft = null;
  }
  return null;
}

function comeBack(room: Room, seat: Seat, now: number): void {
  if (room.emptySince !== null) {
    // Sin nadie dentro el tiempo no corre.
    const pause = now - room.emptySince;
    room.movedAt += pause;
    room.deadline += pause;
    for (const other of room.seats) if (other.leftAt !== null) other.leftAt += pause;
    room.emptySince = null;
  }
  seat.leftAt = null;
  seat.left = false;
  if (!seat.away) return;
  seat.away = !hasTime(room, room.seats.indexOf(seat), now);
  seat.returning = seat.away;
}

/** Si a quien vuelve le queda tiempo. La primera vez en cada turno se le asegura un mínimo. */
function hasTime(room: Room, player: number, now: number): boolean {
  if (!room.state) return true;
  const deciding = decider(room.state) === player;
  // Su turno está parado mientras el rival se defiende.
  const paused = !deciding && room.state.active === player && room.turnLeft !== null;
  if (!deciding && !paused) return true;
  const left = deciding ? room.deadline - now : (room.turnLeft as number);
  if (left >= TIMES.comeback) return true;
  if (room.extended.includes(player)) return left > 0;
  room.extended.push(player);
  if (deciding) room.deadline = now + TIMES.comeback;
  else room.turnLeft = TIMES.comeback;
  return true;
}

function checkEmpty(room: Room, now: number): void {
  if (!room.seats.some(isHere)) room.emptySince ??= now;
}
