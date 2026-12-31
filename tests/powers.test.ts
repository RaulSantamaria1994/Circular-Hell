import { describe, expect, it } from "vitest";
import { chooseAction } from "../src/ai/ai.ts";
import {
  type Action,
  actionCost,
  applyAction,
  canRecruitAt,
  createGame,
  type GameState,
  legalActions,
  nextHarvest,
  POWER_IDS,
  POWERS,
  type PowerId,
  powerPrice,
  RULES,
  remember,
  secretLimit,
  undo,
  viewFor,
} from "../src/engine/index.ts";
import { parseAction } from "../src/online/protocol.ts";
import { act, army, openGame, pass, place, reasonFor, sectorAt } from "./helpers.ts";

const buy = (power: PowerId): Action => ({ type: "power", power });
/** Todos los poderes de la partida, estén donde estén. */
const allOf = (state: GameState) => [
  ...state.table,
  ...state.powerDeck,
  ...state.players.flatMap(({ powers }) => powers),
];

describe("la mesa de poderes", () => {
  it("empieza con nueve distintos al azar, y los demás no se ven", () => {
    const [one, other] = [3, 4].map((seed) => createGame({ seed }));
    for (const state of [one, other]) {
      expect(state.table).toHaveLength(RULES.tablePowers);
      expect(allOf(state).toSorted()).toEqual([...POWER_IDS].sort());
      expect(viewFor(state, 0)).not.toHaveProperty("powerDeck");
    }
    expect(one.table).not.toEqual(other.table);
  });

  it("comprar gasta una acción y azufre, y cada poder encarece el siguiente", () => {
    let state = openGame();
    const [first, second, third] = state.table;
    for (const [i, power] of [first, second, third].entries()) {
      const { brimstone } = state.players[0];
      expect(powerPrice(state.players[0])).toBe(RULES.powerCost + i * RULES.powerStep);
      state = act(state, buy(power));
      expect(state.players[0].brimstone).toBe(brimstone - RULES.powerCost - i * RULES.powerStep);
    }
    expect(state.actionsLeft).toBe(0);
    expect(state.players[0].powers).toEqual([first, second, third]);
    expect(powerPrice(state.players[1])).toBe(RULES.powerCost);
  });

  it("solo se compra lo que hay en la mesa y se puede pagar", () => {
    const state = openGame();
    const [power] = state.table;
    expect(reasonFor(state, buy(state.powerDeck[0]))).toMatch(/no está en la mesa/);
    state.players[0].brimstone = RULES.powerCost - 1;
    expect(reasonFor(state, buy(power))).toMatch(/azufre/);
    state.players[0].brimstone = RULES.powerCost;
    expect(legalActions(state).filter(({ type }) => type === "power")).toHaveLength(
      RULES.tablePowers,
    );
    state.actionsLeft = 0;
    expect(reasonFor(state, buy(power))).toMatch(/acciones/);
    state.actionsLeft = 1;
    const next = act(state, buy(power));
    next.actionsLeft = 1;
    expect(reasonFor(next, buy(power))).toMatch(/no está en la mesa/);
  });

  it("se repone al acabar el turno, hasta que se acaban", () => {
    let state = openGame();
    const [power] = state.table;
    const [next] = state.powerDeck;
    state = act(state, buy(power));
    expect(state.table).toHaveLength(RULES.tablePowers - 1);
    state = pass(state);
    expect(state.table).toHaveLength(RULES.tablePowers);
    expect(state.table.at(-1)).toBe(next);
    expect(allOf(state).toSorted()).toEqual([...POWER_IDS].sort());

    state.powerDeck = [];
    state.table = state.table.slice(0, 2);
    state = pass(act(state, buy(state.table[0])));
    expect(state.table).toHaveLength(1);
  });

  it("la compra se deshace, salvo la de Susurros, que enseña una misión", () => {
    const state = openGame();
    state.table = ["fury", "whispers"];
    const bought = act(state, buy("fury"));
    const past = remember([], state, bought);
    expect(past).toHaveLength(1);
    const back = undo(bought, past[0]);
    expect(back.table).toEqual(state.table);
    expect(back.players[0]).toEqual(state.players[0]);
    expect(remember([], state, act(state, buy("whispers")))).toEqual([]);
  });

  it("un mensaje de la sala solo vale con un poder que exista", () => {
    expect(parseAction({ type: "power", power: "fury", extra: 1 })).toEqual(buy("fury"));
    expect(parseAction({ type: "power", power: "nada" })).toBeNull();
    expect(parseAction({ type: "power" })).toBeNull();
  });
});

describe("lo que hace cada poder", () => {
  const withPower = (...powers: PowerId[]) => {
    const state = openGame();
    state.players[0].powers = powers;
    return state;
  };

  it("los de cosecha dan lo suyo en cada una", () => {
    const base = nextHarvest(openGame(), 0);
    const souls = [POWERS.tithe, POWERS.vein, POWERS.oracle].reduce(
      (sum, p) => sum + (p.souls ?? 0),
      0,
    );
    const { brimstone = 0 } = POWERS.vein;
    const { cards = 0 } = POWERS.oracle;
    expect(nextHarvest(withPower("tithe", "vein", "oracle"), 0)).toEqual({
      ...base,
      souls: base.souls + souls,
      brimstone: base.brimstone + brimstone,
      cards: base.cards + cards,
    });
    const hand = (state: GameState) => pass(state, 4).players[0].hand.length;
    expect(hand(withPower("oracle"))).toBe(hand(openGame()) + cards);
  });

  it("Susurros da ya su misión, y la repone como las demás", () => {
    let state = openGame();
    state.table = ["whispers"];
    const { length } = state.players[0].missions;
    state = act(state, buy("whispers"));
    expect(state.players[0].missions).toHaveLength(length + 1);
    expect(secretLimit(state, 0)).toBe(RULES.secretMissions + 1);
    state.players[0].missions = [];
    expect(pass(state, 4).players[0].missions).toHaveLength(RULES.secretMissions + 1);
  });

  it("los que ahorran acciones, siempre o solo la primera vez del turno", () => {
    const state = openGame();
    const { id } = place(sectorAt(state, 3, 0), 0, { imp: 2 });
    const mine = Object.assign(sectorAt(state, 2, 0), { owner: 0, terrain: "souls" as const });
    const units = army({ imp: 1 });
    const actions: Action[] = [
      { type: "march", from: id, to: mine.id, units },
      { type: "recruit", sector: id, units },
      { type: "build", sector: mine.id, building: "mine" },
      { type: "card", card: "vortex", target: { ring: 1, steps: 1 } },
    ];
    state.players[0].hand = ["vortex"];
    const costs = (now: GameState) => actions.map((action) => actionCost(now, action));
    expect(costs(state)).toEqual([1, 1, 1, 1]);
    state.players[0].powers = ["haste", "levy", "works", "spells"];
    state.actionsLeft = 0;
    const next = actions.reduce((now, action) => act(now, action), state);
    expect(next.actionsLeft).toBe(0);
    expect(costs(next)).toEqual([1, 1, 0, 0]);
    const later = pass(next, 4);
    expect(costs(later)).toEqual([0, 0, 0, 0]);
  });

  it("Alas negras deja cruzar a cualquier tropa un sector que no sea de un rival", () => {
    const reach = (...powers: PowerId[]) =>
      ([0, 1, null] as const).map((owner) => {
        const state = withPower(...powers);
        const from = place(sectorAt(state, 3, 0), 0, { colossus: 1 });
        Object.assign(sectorAt(state, 3, 1), { owner });
        const to = Object.assign(sectorAt(state, 3, 2), { owner: null, home: null });
        const units = army({ colossus: 1 });
        return reasonFor(state, { type: "march", from: from.id, to: to.id, units });
      });
    expect(reach()).toEqual(Array(3).fill("Está demasiado lejos."));
    expect(reach("wings")).toEqual([null, "Está demasiado lejos.", null]);
    const far = withPower("wings");
    const from = place(sectorAt(far, 3, 0), 0, { colossus: 1 });
    const to = sectorAt(far, 3, 3).id;
    const march = (target: number) =>
      reasonFor(far, { type: "march", from: from.id, to: target, units: from.units });
    expect(march(to)).toMatch(/demasiado lejos/);
    // Solo en la primera marcha del turno.
    const two = Object.assign(sectorAt(far, 3, 2), { owner: null, home: null }).id;
    Object.assign(sectorAt(far, 3, 1), { owner: null });
    expect(march(two)).toBeNull();
    far.done = ["march"];
    expect(march(two)).toMatch(/demasiado lejos/);
  });

  it("Puertas abiertas deja invocar en todo lo propio", () => {
    const state = openGame();
    const field = place(sectorAt(state, 2, 0), 0, {});
    const rival = place(sectorAt(state, 2, 1), 1, {});
    const recruit = (sector: number): Action => ({
      type: "recruit",
      sector,
      units: army({ imp: 1 }),
    });
    expect(canRecruitAt(state, field, 0)).toBe(false);
    state.players[0].powers = ["gates"];
    expect(act(state, recruit(field.id)).sectors[field.id].units.imp).toBe(1);
    expect(legalActions(state)).toContainEqual(recruit(field.id));
    expect(reasonFor(state, recruit(rival.id))).toMatch(/Solo invocas/);
  });

  it("Segador cobra por las tropas rivales que mueren, al atacar y al defender", () => {
    const { reap = 0 } = POWERS.reaper;
    let seen = 0;
    for (const owner of [0, 1] as const)
      for (let seed = 0; seed < 12; seed++) {
        const start = openGame();
        start.rng = seed;
        start.players[owner].powers = ["reaper"];
        // Mammón contra Leviatán: ninguno gana almas en una batalla por su habilidad.
        start.players[0].faction = "mammon";
        start.players[1].faction = "leviatan";
        const from = place(sectorAt(start, 3, 0), 0, { colossus: 3 });
        const to = place(sectorAt(start, 2, 0), 1, { colossus: 3 });
        const { souls } = start.players[owner];
        let state = act(start, {
          type: "march",
          from: from.id,
          to: to.id,
          units: army({ colossus: 3 }),
        });
        while (state.battle) state = act(state, legalActions(state)[0]);
        const battle = state.events.findLast((event) => event.type === "battle");
        if (battle?.type !== "battle") throw new Error("No ha habido batalla.");
        const dead = (owner === 0 ? battle.defense : battle.attack).losses.colossus;
        expect(state.players[owner].souls).toBe(souls + dead * reap);
        seen += dead;
      }
    expect(seen).toBeGreaterThan(0);
  });
});

it("la IA compra un poder al empezar si no tiene nada mejor que hacer con el azufre", () => {
  const state = openGame();
  for (const sector of state.sectors) if (sector.home !== null) sector.units = army({});
  for (const player of state.players) Object.assign(player, { missions: [], hand: [], souls: 0 });
  const action = chooseAction(viewFor(state, 0));
  expect(action.type).toBe("power");
  expect(applyAction(state, action).ok).toBe(true);
});
