import { describe, expect, it } from "vitest";
import { chooseAction } from "../src/ai/ai.ts";
import {
  type Action,
  decider,
  type GameState,
  legalActions,
  noUnits,
  type PlayerId,
  pickerOf,
  type Seed,
} from "../src/engine/index.ts";
import { shuffle } from "../src/engine/rng.ts";
import { networkOf } from "../src/online/network.ts";
import { type ClientMessage, cleanName, parseMessage } from "../src/online/protocol.ts";
import {
  admit,
  createRoom,
  disconnect,
  dueAt,
  handle,
  type Room,
  roomView,
  TIMES,
  TRAFFIC,
  tick as tickWith,
} from "../src/online/room.ts";
import { follow } from "../src/ui/useRoom.ts";
import { place, sectorAt } from "./helpers.ts";

const ANA = "clave-de-ana-000000000";
const BRUNO = "clave-de-bruno-0000000";
const START = 1_000_000;

// Una semilla distinta en cada jugada, y siempre la misma en cada pasada del test.
const tell = (room: Room, key: string, message: ClientMessage, now = START, seed?: Seed) =>
  handle(room, key, message, now, seed ?? room.move);
const tick = (room: Room, now: number) => tickWith(room, now, room.move);

/** Una sala en juego con Ana de Baal y Bruno de Mammón; la IA lleva los otros dos. */
function playing(seed: Seed = 5): Room {
  const room = createRoom(START);
  expect(tell(room, ANA, { type: "sit", faction: "baal", name: "Ana" })).toBeNull();
  expect(tell(room, BRUNO, { type: "sit", faction: "mammon", name: "Bruno" })).toBeNull();
  expect(tell(room, ANA, { type: "start" }, START, seed)).toBeNull();
  return room;
}
const turnOf = (room: Room) => {
  if (!room.state) throw new Error("La partida no ha empezado.");
  return room.seats[decider(room.state)];
};
const act = (room: Room, key: string, action: Action, now: number) =>
  tell(room, key, { type: "act", move: room.move, action }, now);

/** Quien lucha juega la primera táctica que puede. */
const choose = (room: Room, key: string, now: number) => {
  const { view } = roomView(room, key, now);
  if (!view) throw new Error("No juega.");
  expect(act(room, key, legalActions(view)[0], now)).toBeNull();
};

const isPicking = (room: Room) => pickerOf(room.state as GameState) !== null;
/** La persona a la que le toca decide sin mirar: elige el primer pecado libre o acaba el turno. */
const skip = (room: Room, now: number) =>
  act(
    room,
    turnOf(room).key as string,
    isPicking(room) ? legalActions(room.state as GameState)[0] : { type: "endTurn" },
    now,
  );

/** Deja pasar el tiempo, y a la IA jugar, hasta el turno de esta persona. */
function until(room: Room, key: string, now = START): number {
  let time = now;
  for (let i = 0; isPicking(room) || turnOf(room).key !== key; i++) {
    if (i > 500) throw new Error("No le llega el turno.");
    const other = turnOf(room);
    if (other.key && !other.away) skip(room, time);
    else {
      time = dueAt(room) as number;
      tick(room, time);
    }
  }
  return time;
}

describe("la sala", () => {
  it("admite un número de mensajes cada diez minutos, y lo recuerda al guardarse", () => {
    const room = createRoom(START);
    const flood = Array.from({ length: TRAFFIC.messages }, () => admit(room, START));
    expect(flood.every(Boolean)).toBe(true);
    const saved: Room = structuredClone(room);
    expect(admit(saved, START + TRAFFIC.window - 1)).toBe(false);
    expect(admit(saved, START + TRAFFIC.window)).toBe(true);
    expect(admit(saved, START + TRAFFIC.window)).toBe(true);
  });

  it("cada persona se sienta en un demonio libre y puede cambiar antes de empezar", () => {
    const room = createRoom(START);
    expect(tell(room, ANA, { type: "start" })).toBe("Elige antes un demonio.");
    tell(room, ANA, { type: "sit", faction: "baal", name: "Ana" });
    expect(tell(room, BRUNO, { type: "sit", faction: "baal", name: "B" })).toMatch(/dueño/);
    tell(room, ANA, { type: "sit", faction: "belcebu", name: "Ana" });
    expect(tell(room, BRUNO, { type: "sit", faction: "baal", name: "Bruno" })).toBeNull();
    const names = roomView(room, ANA, START).seats.map(({ faction, name }) => [faction, name]);
    expect(Object.fromEntries(names)).toMatchObject({ belcebu: "Ana", baal: "Bruno" });
    expect(names.filter(([, name]) => name === null)).toHaveLength(2);
  });

  it("al empezar, el lugar de cada asiento es el de su demonio en la partida", () => {
    for (let seed = 1; seed < 12; seed++) {
      const room = playing(seed);
      expect(room.state?.players.map((p) => p.faction)).toEqual(room.seats.map((s) => s.faction));
      expect(tell(room, ANA, { type: "start" })).toMatch(/ya ha empezado/);
      expect(tell(room, ANA, { type: "skill", skill: "easy" })).toMatch(/antes de empezar/);
    }
  });

  it("solo juega quien decide, y no con una jugada atrasada", () => {
    const room = playing();
    const now = until(room, ANA);
    const { move } = room;
    expect(act(room, BRUNO, { type: "endTurn" }, now)).toBe("No es tu turno.");
    expect(act(room, "otra-clave-0000000000000", { type: "endTurn" }, now)).toMatch(/No juegas/);
    const late = { type: "act", move: move - 1, action: { type: "endTurn" } } as const;
    expect(tell(room, ANA, late, now)).toMatch(/ya había avanzado/);
    expect(act(room, ANA, { type: "improve", sector: 0 }, now)).not.toBeNull();
    expect(room.move).toBe(move);
    expect(act(room, ANA, { type: "endTurn" }, now)).toBeNull();
    expect(room.move).toBe(move + 1);
  });

  it("cada uno recibe solo lo suyo, y las claves no salen", () => {
    const room = playing();
    const mine = roomView(room, ANA, START);
    expect(mine.view?.viewer).toBe(mine.you);
    mine.view?.players.forEach((player, id) => {
      const hidden = [...player.hand, ...player.missions].every((item) => item === null);
      expect(hidden).toBe(id !== mine.you);
    });
    expect(roomView(room, "otra-clave-0000000000000", START).view).toBeNull();
    for (const key of [ANA, BRUNO]) {
      const text = JSON.stringify(roomView(room, key, START));
      expect(text).not.toContain(ANA);
      expect(text).not.toContain(BRUNO);
      expect(text).not.toMatch(/"(rng|deck|wheelBag|missionDeck)"/);
    }
  });

  it("quien llega tarde puede relevar a la IA, con tiempo para situarse", () => {
    const room = playing();
    const now = until(room, ANA);
    const free = room.seats.find((seat) => seat.key === null);
    const eva = "clave-de-eva-000000000";
    if (!free) throw new Error("Falta un asiento libre.");
    expect(tell(room, eva, { type: "sit", faction: "baal", name: "Eva" }, now)).toMatch(/dueño/);
    expect(tell(room, eva, { type: "sit", faction: free.faction, name: "Eva" }, now)).toBeNull();
    expect(roomView(room, eva, now).view?.viewer).toBe(room.seats.indexOf(free));
    expect(free.away).toBe(false);

    // Si a la IA se le iba a acabar el turno, quien la releva tiene medio minuto.
    tell(room, eva, { type: "leave" }, now);
    const later = until(room, ANA, now);
    act(room, ANA, { type: "endTurn" }, later);
    while (turnOf(room) !== free) tick(room, Math.max(dueAt(room) as number, room.deadline));
    room.deadline = room.movedAt + 1000;
    tell(room, eva, { type: "sit", faction: free.faction, name: "Eva" }, room.movedAt);
    expect(roomView(room, eva, room.movedAt).left).toBe(TIMES.comeback);
  });
});

describe("deshacer", () => {
  /** Invoca un Diablillo en la ciudadela: no descubre nada. */
  const recruit = (room: Room, key: string, now: number) => {
    const sector = room.state?.sectors.find((s) => s.home === room.seats.indexOf(turnOf(room)));
    if (!sector) throw new Error("Falta la ciudadela.");
    const units = { ...noUnits(), imp: 1 };
    expect(act(room, key, { type: "recruit", sector: sector.id, units }, now)).toBeNull();
  };
  const back = (room: Room, key: string, now: number, move = room.move) =>
    tell(room, key, { type: "undo", move }, now);

  it("vuelve atrás de una en una, y solo quien juega", () => {
    const room = playing();
    const now = until(room, ANA);
    const board = () => [room.state?.players, room.state?.sectors];
    const before = structuredClone(board());
    expect(roomView(room, ANA, now).undo).toBe(false);
    expect(back(room, ANA, now)).toMatch(/Ya no/);
    recruit(room, ANA, now);
    recruit(room, ANA, now);
    expect(roomView(room, ANA, now).undo).toBe(true);
    expect(roomView(room, BRUNO, now).undo).toBe(false);
    expect(back(room, BRUNO, now)).toBe("No es tu turno.");
    expect(back(room, ANA, now, room.move - 1)).toMatch(/ya había avanzado/);
    const { move } = room;
    expect(back(room, ANA, now)).toBeNull();
    expect(back(room, ANA, now)).toBeNull();
    expect(room.move).toBe(move + 2);
    expect(board()).toEqual(before);
    expect(back(room, ANA, now)).toMatch(/Ya no/);
  });

  it("no devuelve tiempo ni pasa de un turno a otro", () => {
    const room = playing();
    const now = until(room, ANA);
    const left = roomView(room, ANA, now).left as number;
    recruit(room, ANA, now + 5000);
    back(room, ANA, now + 9000);
    expect(roomView(room, ANA, now + 9000).left).toBe(left - 9000);
    recruit(room, ANA, now + 9000);
    act(room, ANA, { type: "endTurn" }, now + 9000);
    expect(room.past).toEqual([]);
  });

  it("quien ocupa un asiento no deshace lo de quien se fue", () => {
    const room = playing();
    const now = until(room, ANA);
    const { faction } = turnOf(room);
    recruit(room, ANA, now);
    tell(room, ANA, { type: "leave" }, now);
    const eva = "clave-de-eva-000000000";
    expect(tell(room, eva, { type: "sit", faction, name: "Eva" }, now)).toBeNull();
    expect(roomView(room, eva, now).undo).toBe(false);
  });

  it("no deshace lo que ha jugado la IA por ti", () => {
    const room = playing();
    const now = until(room, ANA);
    recruit(room, ANA, now);
    room.deadline = now + 1000;
    tick(room, now + 1000);
    expect(turnOf(room).away).toBe(true);
    tick(room, dueAt(room) as number);
    tell(room, ANA, { type: "back" }, room.movedAt);
    expect(roomView(room, ANA, room.movedAt).undo).toBe(false);
  });

  it("una sala de antes de que se pudiera deshacer sigue jugando", () => {
    const room = playing();
    const now = until(room, ANA);
    delete room.past;
    expect(roomView(room, ANA, now).undo).toBe(false);
    expect(back(room, ANA, now)).toMatch(/Ya no/);
    recruit(room, ANA, now);
    expect(back(room, ANA, now)).toBeNull();
  });
});

describe("lo que no se puede averiguar", () => {
  it("quien ha llevado un demonio no puede sentarse en otro para mirar su mano", () => {
    const room = playing();
    const free = room.seats.find((seat) => seat.key === null);
    if (!free) throw new Error("Falta un asiento libre.");
    tell(room, ANA, { type: "leave" });
    expect(tell(room, ANA, { type: "sit", faction: free.faction, name: "Ana" })).toMatch(/otro/);
    expect(roomView(room, ANA, START).view).toBeNull();
    expect(tell(room, ANA, { type: "sit", faction: "baal", name: "Ana" })).toBeNull();
  });

  it("los cuatro números de la semilla cuentan en el reparto", () => {
    const base: Seed = [11, 22, 33, 44];
    const deal = (seed: Seed) => {
      const { players, deck, sectors } = playing(seed).state ?? {};
      return JSON.stringify([players, deck, sectors]);
    };
    const deals = [base, ...base.map((_, i) => base.with(i, 99) as Seed)].map(deal);
    expect(new Set(deals).size).toBe(5);
    expect(deal(base)).toBe(deals[0]);
  });

  it("cada acción estrena azar, también las de la IA", () => {
    const room = playing([1, 2, 3, 4]);
    const now = until(room, ANA);
    tell(
      room,
      ANA,
      { type: "act", move: room.move, action: { type: "endTurn" } },
      now,
      [5, 6, 7, 8],
    );
    expect(room.state?.rng).toEqual([5, 6, 7, 8]);
    for (let i = 0; turnOf(room).key; i++) {
      expect(i).toBeLessThan(5);
      skip(room, now);
    }
    tickWith(room, dueAt(room) as number, [9, 9, 9, 1000]);
    // El último número cuenta los sorteos de la acción.
    const drawn = (room.state as GameState).rng as number[];
    expect(drawn[3]).toBeGreaterThanOrEqual(1000);
  });

  it("el azar de cuatro números reparte por igual", () => {
    const random = { rng: [1, 2, 3, 4] as Seed };
    const first = [0, 0, 0, 0, 0, 0];
    for (let i = 0; i < 12_000; i++) first[shuffle(random, [0, 1, 2, 3, 4, 5])[0]]++;
    for (const count of first) expect(Math.abs(count - 2000)).toBeLessThan(200);
  });
});

describe("el reloj", () => {
  it("al agotarse el turno juega la IA hasta que la persona vuelve", () => {
    const room = playing();
    const now = until(room, ANA);
    expect(roomView(room, ANA, now).left).toBe(TIMES.turn);
    expect(dueAt(room)).toBe(now + TIMES.turn);
    expect(tick(room, now + TIMES.turn - 1)).toBe("nothing");
    const late = now + TIMES.turn;
    expect(tick(room, late)).toBe("changed");
    expect(turnOf(room)).toMatchObject({ key: ANA, away: true });
    const { move } = room;
    tick(room, late + TIMES.ai);
    expect(room.move).toBe(move + 1);
    expect(tell(room, ANA, { type: "back" }, late + 1000)).toBeNull();
    expect(room.seats.find((seat) => seat.key === ANA)?.away).toBe(false);
  });

  it("elegir pecado tiene su propio reloj, y el turno empieza entero después", () => {
    const room = playing();
    let now = START;
    const step = () => {
      if (turnOf(room).key) skip(room, now);
      else {
        now = dueAt(room) as number;
        tick(room, now);
      }
    };
    for (let round = 1; round < 3; round++) {
      while (!isPicking(room)) step();
      expect(room.state?.round).toBe(round);
      for (let left = 4; left > 0; left--) {
        expect(isPicking(room)).toBe(true);
        expect(room.deadline - now).toBe(TIMES.pick);
        step();
      }
      expect(isPicking(room)).toBe(false);
      expect(room.deadline - now).toBe(TIMES.turn);
      expect(room.turnLeft).toBeNull();
    }
  });

  it("si no elige pecado a tiempo, lo elige la IA", () => {
    const room = playing();
    let now = START;
    while (turnOf(room).key !== ANA) {
      if (turnOf(room).key) skip(room, now);
      else {
        now = dueAt(room) as number;
        tick(room, now);
      }
    }
    expect(isPicking(room)).toBe(true);
    expect(tick(room, now + TIMES.pick - 1)).toBe("nothing");
    tick(room, now + TIMES.pick);
    expect(turnOf(room)).toMatchObject({ key: ANA, away: true });
    const { move } = room;
    tick(room, now + TIMES.pick + TIMES.ai);
    expect(room.move).toBe(move + 1);
    tell(room, ANA, { type: "back" }, now + TIMES.pick + TIMES.ai);
    expect(room.seats.find((seat) => seat.key === ANA)?.away).toBe(false);
  });

  it("quien vuelve en mitad de su turno tiene medio minuto", () => {
    const room = playing();
    const late = until(room, ANA) + TIMES.turn;
    tick(room, late);
    tell(room, ANA, { type: "back" }, late + 10);
    expect(roomView(room, ANA, late + 10).left).toBe(TIMES.comeback);
  });

  it("si se desconecta, la IA espera 20 segundos y juega; al volver recupera su demonio", () => {
    const room = playing();
    const now = until(room, ANA);
    disconnect(room, ANA, now + 5000);
    expect(roomView(room, BRUNO, now).seats.find((s) => s.name === "Ana")?.online).toBe(false);
    expect(dueAt(room)).toBe(now + 5000 + TIMES.grace);
    tell(room, ANA, { type: "hello", key: ANA }, now + 9000);
    expect(dueAt(room)).toBe(now + TIMES.turn);
    disconnect(room, ANA, now + 10_000);
    tick(room, now + 10_000 + TIMES.grace);
    expect(turnOf(room)).toMatchObject({ key: ANA, away: true });
    tell(room, ANA, { type: "hello", key: ANA }, now + 40_000);
    expect(turnOf(room)).toMatchObject({ key: ANA, away: false, leftAt: null });
  });

  /** Ana ataca a Bruno con lo que ha pasado `spent` desde que empezó su turno. */
  function ambush(spent = 60_000) {
    const room = playing();
    const now = until(room, ANA);
    const state = room.state as GameState;
    const [ana, bruno] = [ANA, BRUNO].map(
      (key) => room.seats.findIndex((seat) => seat.key === key) as PlayerId,
    );
    const from = place(sectorAt(state, 2, 0), ana, { colossus: 5 });
    const to = place(sectorAt(state, 2, 1), bruno, { colossus: 5 });
    for (const sector of [from, to]) Object.assign(sector, { revealed: true, guardian: 0 });
    state.actionsLeft = 3;
    const march: Action = { type: "march", from: from.id, to: to.id, units: from.units };
    expect(act(room, ANA, march, now + spent)).toBeNull();
    return { room, now: now + spent, left: TIMES.turn - spent };
  }
  it("el turno se para mientras el otro elige táctica, y sigue donde estaba", () => {
    const { room, now, left } = ambush();
    expect(roomView(room, ANA, now).left).toBe(left);
    choose(room, ANA, now + 1000);
    expect(turnOf(room).key).toBe(BRUNO);
    expect(roomView(room, BRUNO, now + 1000).left).toBe(TIMES.defense);
    choose(room, BRUNO, now + 41_000);
    expect(roomView(room, ANA, now + 41_000).left).toBe(left - 1000);
    // En la ronda siguiente, quien defiende vuelve a tener su tiempo entero.
    choose(room, ANA, now + 42_000);
    expect(roomView(room, BRUNO, now + 42_000).left).toBe(TIMES.defense);
  });

  it("una sala en espera de la versión anterior empieza con el reloj en marcha", () => {
    const room = createRoom(START);
    tell(room, ANA, { type: "sit", faction: "baal", name: "Ana" });
    const { turnLeft: _, ...old } = room;
    const start = (seed: number) => {
      const saved = JSON.parse(JSON.stringify(old)) as Room;
      expect(tell(saved, ANA, { type: "start" }, START, seed)).toBeNull();
      return saved;
    };
    // Tiene que empezar ella: al cambiar de turno el dato se corrige solo.
    const saved = Array.from({ length: 40 }, (_, i) => start(i + 1)).find(
      (one) => turnOf(one).key === ANA,
    );
    if (!saved) throw new Error("Ana no empieza con ninguna de estas semillas.");
    expect(roomView(saved, ANA, START + 1000).left).toBe(TIMES.pick - 1000);
    expect(act(saved, ANA, { type: "pick", sin: "wrath" }, START + 1000)).toBeNull();
    expect(saved.turnLeft).toBeNull();
  });

  it("si quien defiende se cae en mitad de la batalla, la acaba la IA y puede volver", () => {
    const { room, now, left } = ambush();
    choose(room, ANA, now);
    disconnect(room, BRUNO, now + 1000);
    const late = now + 1000 + TIMES.grace;
    expect(dueAt(room)).toBe(late);
    tick(room, late);
    expect(turnOf(room)).toMatchObject({ key: BRUNO, away: true });
    tick(room, late + TIMES.aiTactic);
    expect(room.state?.battle?.rounds).toHaveLength(1);
    expect(turnOf(room).key).toBe(ANA);
    expect(roomView(room, ANA, late + TIMES.aiTactic).left).toBe(left);
    tell(room, BRUNO, { type: "hello", key: BRUNO }, late + 5000);
    choose(room, ANA, late + 5000);
    expect(turnOf(room)).toMatchObject({ key: BRUNO, away: false });
    choose(room, BRUNO, late + 6000);
  });

  it("si quien ataca se cae en mitad de la batalla, la IA la acaba y sigue su turno", () => {
    const { room, now } = ambush();
    choose(room, ANA, now);
    choose(room, BRUNO, now);
    disconnect(room, ANA, now);
    let time = now;
    for (let i = 0; room.state?.battle; i++) {
      expect(i).toBeLessThan(20);
      if (turnOf(room).key === BRUNO) choose(room, BRUNO, time);
      else {
        time = dueAt(room) as number;
        tick(room, time);
      }
    }
    expect(turnOf(room)).toMatchObject({ key: ANA, away: true });
    expect(room.turnLeft).toBeNull();
  });

  it("quien vuelve mientras su rival se defiende también tiene medio minuto", () => {
    const { room, now } = ambush(TIMES.turn - 1000);
    choose(room, ANA, now);
    const seat = room.seats.find((other) => other.key === ANA);
    if (!seat) throw new Error("Falta Ana.");
    seat.away = true;
    tell(room, ANA, { type: "back" }, now);
    expect(seat.away).toBe(false);
    choose(room, BRUNO, now);
    expect(roomView(room, ANA, now).left).toBe(TIMES.comeback);
  });

  it("el margen de quien vuelve se da una vez por turno", () => {
    const ways: ((room: Room, now: number) => void)[] = [
      (room, now) => tell(room, ANA, { type: "back" }, now),
      (room, now) => {
        disconnect(room, ANA, now);
        tell(room, ANA, { type: "hello", key: ANA }, now);
      },
      (room, now) => {
        tell(room, ANA, { type: "leave" }, now);
        tell(room, ANA, { type: "sit", faction: "baal", name: "Ana" }, now);
      },
    ];
    for (const comeBack of ways) {
      const room = playing();
      const start = until(room, ANA);
      const { move } = room;
      // Vuelve una y otra vez, siempre antes de que la IA llegue a jugar.
      let now = start + TIMES.turn - 100;
      while (room.move === move && now < start + 10 * TIMES.turn) {
        comeBack(room, now);
        now += 500;
        tick(room, now);
      }
      expect(now - start).toBeLessThan(TIMES.turn + TIMES.comeback + 2 * TIMES.ai + 1000);
      expect(now - start).toBeGreaterThan(TIMES.turn);
    }
  });

  it("quien vuelve sin margen recupera el mando al cambiar el turno", () => {
    const room = playing();
    const now = until(room, ANA) + TIMES.turn;
    tick(room, now);
    tell(room, ANA, { type: "back" }, now);
    const late = now + TIMES.comeback;
    tick(room, late);
    const mine = () => roomView(room, ANA, late).seats[roomView(room, ANA, late).you as PlayerId];
    expect(mine()).toMatchObject({ away: true, returning: false });
    tell(room, ANA, { type: "back" }, late);
    expect(mine()).toMatchObject({ away: true, returning: true });
    while (turnOf(room).key === ANA) tick(room, dueAt(room) as number);
    expect(mine()).toMatchObject({ away: false, returning: false });
  });

  it("en el turno siguiente vuelve a haber margen", () => {
    const room = playing();
    let now = until(room, ANA) + TIMES.turn;
    for (let turn = 0; turn < 2; turn++) {
      tick(room, now);
      tell(room, ANA, { type: "back" }, now);
      expect(roomView(room, ANA, now).left).toBe(TIMES.comeback);
      act(room, ANA, { type: "endTurn" }, now);
      now = until(room, ANA, now) + TIMES.turn;
    }
  });

  it("salir de un asiento que no decide no retrasa a la IA", () => {
    const room = playing();
    const late = until(room, ANA) + TIMES.turn;
    tick(room, late);
    tell(room, BRUNO, { type: "leave" }, late + 500);
    expect(dueAt(room)).toBe(late + TIMES.ai);
  });

  it("una acción rechazada no devuelve el mando", () => {
    const room = playing();
    const late = until(room, ANA) + TIMES.turn;
    tick(room, late);
    expect(act(room, ANA, { type: "improve", sector: 0 }, late)).not.toBeNull();
    expect(turnOf(room).away).toBe(true);
    expect(act(room, ANA, { type: "buy" }, late)).toBeNull();
    expect(turnOf(room)).toMatchObject({ key: ANA, away: false });
  });

  it("sin nadie conectado la partida espera, y a los 7 días se borra", () => {
    const room = playing();
    const now = until(room, ANA);
    disconnect(room, BRUNO, now + 1000);
    disconnect(room, ANA, now + 2000);
    const { move } = room;
    expect(tick(room, now + TIMES.turn * 20)).toBe("nothing");
    expect(room.move).toBe(move);
    const back = now + 2000 + 3600_000;
    tell(room, ANA, { type: "hello", key: ANA }, back);
    expect(roomView(room, ANA, back).left).toBe(TIMES.turn - 2000);
    disconnect(room, ANA, back);
    expect(tick(room, back + TIMES.forget - 1)).toBe("nothing");
    expect(tick(room, back + TIMES.forget)).toBe("forgotten");
  });

  it("si todos dejan su asiento, la sala también se queda vacía", () => {
    const room = playing();
    tell(room, ANA, { type: "leave" });
    expect(room.emptySince).toBeNull();
    tell(room, BRUNO, { type: "leave" });
    expect(dueAt(room)).toBe(START + TIMES.forget);
  });
});

it("una partida entera acaba, también tras guardarse y leerse en cada paso", () => {
  let room = playing(3);
  let now = START;
  for (let i = 0; room.state?.winner === null; i++) {
    if (i > 2000) throw new Error("La partida no acaba.");
    room = JSON.parse(JSON.stringify(room));
    const { key } = turnOf(room);
    const view = key && roomView(room, key, now).view;
    if (key && view) {
      expect(act(room, key, chooseAction(view), now)).toBeNull();
    } else {
      now = dueAt(room) as number;
      expect(tick(room, now)).toBe("changed");
    }
  }
  expect(roomView(room, ANA, now)).toMatchObject({ phase: "over", left: null });
  expect(dueAt(room)).toBeNull();
}, 30_000);

describe("la revancha", () => {
  /** La sala de Ana y Bruno con la partida acabada tras unas jugadas. */
  const finished = () => {
    const room = playing();
    until(room, ANA);
    act(room, ANA, { type: "endTurn" }, START);
    if (room.state) room.state.winner = 0;
    return room;
  };
  const people = (room: Room) =>
    Object.fromEntries(room.seats.filter((s) => s.key).map((s) => [s.faction, s.name]));

  it("vuelve a la sala con los mismos asientos, y la partida nueva empieza de cero", () => {
    const room = finished();
    room.skill = "easy";
    room.extended = [0];
    expect(tell(room, BRUNO, { type: "rematch" })).toBeNull();
    expect(roomView(room, ANA, START)).toMatchObject({ phase: "lobby", move: 0, view: null });
    expect(people(room)).toEqual({ baal: "Ana", mammon: "Bruno" });
    // La otra persona también la pide: no pasa nada.
    expect(tell(room, ANA, { type: "rematch" })).toBeNull();
    // Se puede cambiar de demonio, y mirar en la partida nueva solo el que se lleva.
    expect(tell(room, ANA, { type: "sit", faction: "belcebu", name: "Ana" })).toBeNull();
    expect(tell(room, BRUNO, { type: "start" }, START + 1, 8)).toBeNull();
    expect(room).toMatchObject({ skill: "easy", past: [], extended: [], turnLeft: null });
    expect(room.owners.map(({ faction }) => faction).sort()).toEqual(["belcebu", "mammon"]);
    expect(room.deadline).toBe(START + 1 + TIMES.pick);
    const { view } = roomView(room, ANA, START + 1);
    expect(view).toMatchObject({ round: 1, winner: null });
    expect(view?.players[view.viewer].faction).toBe("belcebu");
  });

  it("solo la pide quien está sentado, y con la partida acabada", () => {
    const room = playing();
    expect(tell(room, ANA, { type: "rematch" })).toBe("La partida no ha terminado.");
    const over = finished();
    expect(tell(over, "otra-clave-0000000000", { type: "rematch" })).toMatch(/No juegas/);
    expect(over.state).not.toBeNull();
  });

  it("quien sale al acabar sigue en el final, y deja libre su demonio en la revancha", () => {
    const room = finished();
    tell(room, BRUNO, { type: "leave" });
    disconnect(room, BRUNO, START + 1);
    const names = roomView(room, ANA, START).seats.map(({ name }) => name);
    expect(names).toContain("Bruno");
    tell(room, ANA, { type: "rematch" });
    expect(people(room)).toEqual({ baal: "Ana" });
  });

  it("quien pierde la conexión un momento, o vuelve tras salir, conserva su demonio", () => {
    const room = finished();
    disconnect(room, ANA, START);
    tell(room, BRUNO, { type: "leave" });
    expect(room.emptySince).not.toBeNull();
    tell(room, BRUNO, { type: "hello", key: BRUNO }, START + 5);
    tell(room, BRUNO, { type: "rematch" }, START + 5);
    expect(people(room)).toEqual({ baal: "Ana", mammon: "Bruno" });
    expect(room.seats.some((seat) => seat.away || seat.returning)).toBe(false);
  });

  it("quien estaba ausente y pierde la conexión sin salir conserva su demonio", () => {
    const room = finished();
    for (const seat of room.seats) if (seat.key === BRUNO) seat.away = true;
    disconnect(room, BRUNO, START);
    tell(room, ANA, { type: "rematch" });
    expect(people(room)).toEqual({ baal: "Ana", mammon: "Bruno" });
  });

  it("quien sale en una pestaña y pide la revancha en otra conserva su demonio", () => {
    const room = finished();
    tell(room, ANA, { type: "leave" });
    tell(room, ANA, { type: "rematch" });
    expect(people(room)).toEqual({ baal: "Ana", mammon: "Bruno" });
  });

  it("quien lee el final no lo pierde hasta que empieza otra partida", () => {
    const room = finished();
    const see = () => roomView(room, ANA, START);
    const start = { room: null, ended: null, games: 0 };
    const end = see();
    const over = { room: end, ...follow(start, end) };
    tell(room, BRUNO, { type: "rematch" });
    const lobby = { room: see(), ...follow(over, see()) };
    expect(lobby.ended).toBe(end);
    tell(room, BRUNO, { type: "start" });
    expect(follow(lobby, see())).toEqual({ ended: null, games: 1 });
    // Sin conexión no se ve ni el final ni la sala: también es otra partida.
    const missed = { room: { ...see(), move: 300 }, ended: null, games: 0 };
    expect(follow(missed, see()).games).toBe(1);
    expect(follow({ ...missed, room: see() }, see()).games).toBe(0);
  });
});

describe("los mensajes", () => {
  const parse = (value: unknown) => parseMessage(JSON.stringify(value));
  const parsed = (action: unknown) => parse({ type: "act", move: 1, action });

  it("deja pasar cualquier acción que el motor da por legal", () => {
    const seen = new Set<string>();
    for (let seed = 1; seed < 5; seed++) {
      const room = playing(seed);
      for (let i = 0; i < 150 && room.state?.winner === null; i++) {
        for (const action of legalActions(room.state)) {
          seen.add(action.type);
          expect(parsed(action)).toEqual({ type: "act", move: 1, action });
        }
        for (const seat of room.seats) seat.away = true;
        tick(room, dueAt(room) as number);
      }
    }
    expect(seen.size).toBeGreaterThan(10);
  }, 30_000);

  it("rechaza lo que no entiende", () => {
    for (const text of ["", "{", "null", "[]", "3", '{"type":"otra"}', "x".repeat(5000), 7])
      expect(parseMessage(text)).toBeNull();
    expect(parse({ type: "hello", key: "corta" })).toBeNull();
    expect(parse({ type: "sit", faction: "nadie", name: "x" })).toBeNull();
    expect(parse({ type: "sit", faction: "baal", name: " \u200B " })).toBeNull();
    expect(parse({ type: "skill", skill: "imposible" })).toBeNull();
    expect(parse({ type: "undo", move: 3, extra: 1 })).toEqual({ type: "undo", move: 3 });
    expect(parse({ type: "undo" })).toBeNull();
    expect(parse({ type: "rematch", extra: 1 })).toEqual({ type: "rematch" });
    expect(parse({ type: "act", move: 1.5, action: { type: "endTurn" } })).toBeNull();
    const units = { imp: -1, hound: 0, colossus: 0 };
    for (const action of [
      { type: "march", from: 0, to: 1, units },
      { type: "march", from: 0, to: 99, units: { ...units, imp: 1 } },
      { type: "march", from: 0, to: 1, units: { imp: 1 } },
      { type: "build", sector: 1, building: "constructor" },
      { type: "card", card: "__proto__" },
      { type: "card", card: "quake", target: { steps: "1" } },
      { type: "card", card: "quake" },
      { type: "card", card: "edict", target: { mission: "constructor" } },
      { type: "twist", ring: 4, spin: 1 },
      { type: "bid", ring: 2, spin: 0, souls: 1 },
      { type: "bid", ring: 2, spin: 1, souls: "1" },
      { type: "burn", card: "quake", gain: "souls" },
      { type: "tactic" },
      { type: "tactic", tactics: "clash" },
      { type: "tactic", tactics: ["constructor"] },
      { type: "tactic", tactics: ["clash", "line", "speed", "dodge"] },
    ])
      expect(parsed(action), JSON.stringify(action)).toBeNull();
  });

  it("quita de una acción los campos que no conoce", () => {
    expect(parsed({ type: "endTurn", trampa: 1 })).toEqual({
      type: "act",
      move: 1,
      action: { type: "endTurn" },
    });
  });

  it("limpia los apodos", () => {
    expect(cleanName("  Ana \n\t María  ")).toBe("Ana María");
    expect(cleanName("a\u202Eb\u200Bc")).toBe("a b c");
    expect([...cleanName("👹".repeat(40))]).toHaveLength(16);
  });
});

it("la IA espera a que lleguen sus tropas antes de la primera táctica", () => {
  const room = playing();
  const waits = new Set<string>();
  for (let i = 0, now = START; i < 600 && waits.size < 2; i++) {
    const { key, away } = turnOf(room);
    now = key && !away ? now + 1000 : (dueAt(room) as number);
    const battle = room.state?.battle;
    if (battle && !key) waits.add(`${battle.orders.attack.length} ${now - room.movedAt}`);
    if (!key || away) tick(room, now);
    else if (battle) choose(room, key, now);
    else skip(room, now);
  }
  expect([...waits].sort()).toEqual([`0 ${TIMES.ai}`, `1 ${TIMES.aiTactic}`]);
});

const seats: PlayerId[] = [0, 1, 2, 3];
it("todos los asientos llegan a jugar una persona", () => {
  const seen = new Set<number>();
  for (let seed = 1; seed < 40; seed++)
    seen.add(playing(seed).seats.findIndex((seat) => seat.key === ANA));
  expect([...seen].sort()).toEqual(seats);
});

it("cuenta juntos los dispositivos de una misma conexión a Internet", () => {
  expect(networkOf("203.0.113.9")).toBe("203.0.113.9");
  expect(networkOf("::ffff:203.0.113.9")).not.toBe(networkOf("::ffff:203.0.113.8"));
  const home = networkOf("2001:db8:1:2:aaaa:bbbb:cccc:dddd");
  expect(home).toBe("2001:db8:1:2");
  expect(networkOf("2001:db8:1:2::7")).toBe(home);
  expect(networkOf("2001:db8:1:3::7")).not.toBe(home);
  expect(networkOf("2001:db8::7")).toBe("2001:db8:0:0");
  expect(networkOf("2001:db8::2:3:4:5:6")).toBe("2001:db8:0:2");
  expect(networkOf("")).toBe("");
});
