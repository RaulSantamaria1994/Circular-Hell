import { describe, expect, it } from "vitest";
import {
  type Action,
  areAdjacent,
  BUILDINGS,
  type BuildingId,
  CARD_IDS,
  CARDS,
  createGame,
  harvestOf,
  legalActions,
  RULES,
  type Terrain,
  UNITS,
  viewFor,
} from "../src/engine/index.ts";
import { act, army, lastEvent, openGame, place, reasonFor, sectorAt } from "./helpers.ts";

const endRound = (state: ReturnType<typeof openGame>) => {
  let next = state;
  for (let i = 0; i < 4; i++) next = act(next, { type: "endTurn" });
  return next;
};

describe("turno y ronda", () => {
  it("la rueda gira al final de la ronda el anillo anunciado y anuncia otro", () => {
    const state = openGame();
    const { ring, spin } = state.wheel;
    const beforeLast = act(act(act(state, { type: "endTurn" }), { type: "endTurn" }), {
      type: "endTurn",
    });
    expect(beforeLast.rotation).toEqual([0, 0, 0, 0]);
    const next = act(beforeLast, { type: "endTurn" });
    expect(next.rotation[ring]).toBe(spin);
    expect(next.rotation.filter((r) => r !== 0)).toHaveLength(1);
    expect(next.round).toBe(2);
    expect(next.wheel).not.toEqual(state.wheel);
  });

  it("la rueda gira cada anillo en los dos sentidos cada seis rondas", () => {
    let state = openGame();
    for (let i = 0; i < 6; i++) state = endRound(state);
    expect(state.rotation).toEqual([0, 0, 0, 0]);
  });

  it("la cosecha suma ciudadela, sectores, minas y trono", () => {
    const state = openGame();
    const base = harvestOf(state, 0);
    expect(base).toEqual({
      souls: RULES.citadelSouls,
      brimstone: RULES.citadelBrimstone,
      cards: 0,
      dominion: 0,
    });
    Object.assign(sectorAt(state, 2, 0), {
      terrain: "souls",
      yield: 3,
      owner: 0,
      building: "mine",
      level: 1,
    });
    Object.assign(sectorAt(state, 1, 0), {
      terrain: "ruins",
      yield: 1,
      owner: 0,
      building: "altar",
      level: 1,
    });
    state.sectors[0].owner = 0;
    expect(harvestOf(state, 0)).toEqual({
      souls: base.souls + 3 + RULES.mineYield,
      brimstone: base.brimstone,
      cards: 1,
      dominion: RULES.throneDominion,
    });
    for (const sector of state.sectors) if (sector.building) sector.level = 2;
    Object.assign(state.sectors[0], { building: "pandemonium", level: 1 });
    expect(harvestOf(state, 0)).toMatchObject({
      souls: base.souls + 3 + 2 * RULES.mineYield,
      dominion: RULES.throneDominion,
    });
  });

  it("solo hay tres acciones por turno", () => {
    let state = openGame();
    const recruit = {
      type: "recruit",
      sector: sectorAt(state, 3, 1).id,
      units: army({ imp: 1 }),
    } as const;
    Object.assign(state.sectors[recruit.sector], { owner: 0, building: "portal", level: 1 });
    for (let i = 0; i < RULES.actionsPerTurn; i++) state = act(state, recruit);
    expect(reasonFor(state, recruit)).toMatch(/acciones/);
  });

  it("acaba al cerrar la ronda en que alguien llega a la meta, no antes", () => {
    let state = openGame();
    state.players[1].dominion = RULES.dominionGoal;
    state.players[2].dominion = RULES.dominionGoal + 1;
    for (let i = 0; i < 3; i++) state = act(state, { type: "endTurn" });
    expect(state.winner).toBeNull();
    state = act(state, { type: "endTurn" });
    expect(state.winner).toBe(2);
    expect(reasonFor(state, { type: "endTurn" })).toMatch(/terminado/);
  });

  it("acaba en la última ronda aunque nadie llegue a la meta", () => {
    let state = openGame();
    for (let i = 0; i < RULES.maxRounds; i++) state = endRound(state);
    expect(state.winner).not.toBeNull();
    expect(state.round).toBe(RULES.maxRounds);
  });
});

describe("acciones", () => {
  it("rechaza lo ilegal con un motivo y sin tocar el estado", () => {
    const state = openGame();
    const home = sectorAt(state, 3, 0);
    const rivalHome = sectorAt(state, 3, 2);
    state.players[0].souls = 0;
    const frozen = structuredClone(state);
    const illegal: Action[] = [
      { type: "march", from: home.id, to: home.id, units: army({ imp: 1 }) },
      { type: "march", from: home.id, to: 0, units: army({ imp: 1 }) },
      { type: "march", from: home.id, to: sectorAt(state, 2, 0).id, units: army({ colossus: 1 }) },
      { type: "march", from: home.id, to: sectorAt(state, 2, 0).id, units: army({ imp: -1 }) },
      { type: "march", from: home.id, to: sectorAt(state, 2, 0).id, units: army({ imp: 0.5 }) },
      { type: "march", from: rivalHome.id, to: sectorAt(state, 2, 2).id, units: army({ imp: 1 }) },
      { type: "march", from: 99, to: 0, units: army({ imp: 1 }) },
      { type: "recruit", sector: home.id, units: army({ imp: 1 }) },
      { type: "build", sector: home.id, building: "bastion" },
      { type: "card", card: "gear", target: { ring: 1, steps: 1 } },
      { type: "twist", ring: 1, spin: 1 },
    ];
    for (const action of illegal)
      expect(reasonFor(state, action), JSON.stringify(action)).toBeTruthy();
    expect(state).toEqual(frozen);
  });

  it("no deja invadir ciudadelas ni pasar del límite de tropas", () => {
    const state = openGame();
    const near = sectorAt(state, 3, 1);
    place(near, 0, { imp: 4 });
    expect(
      reasonFor(state, {
        type: "march",
        from: near.id,
        to: sectorAt(state, 3, 2).id,
        units: army({ imp: 4 }),
      }),
    ).toMatch(/ciudadelas/);
    expect(
      reasonFor(state, {
        type: "march",
        from: near.id,
        to: sectorAt(state, 3, 0).id,
        units: army({ imp: 4 }),
      }),
    ).toMatch(/caben/);
  });

  it("los Cerberos solos cruzan un sector propio y acompañados no", () => {
    const state = openGame();
    const home = sectorAt(state, 3, 0);
    const middle = sectorAt(state, 2, 0);
    const inner = state.sectors.find((s) => s.ring === 1 && areAdjacent(state, s, middle));
    if (!inner) throw new Error("sin sector interior");
    const march = (units: Action & { type: "march" }) => reasonFor(state, units);
    const fast = { type: "march", from: home.id, to: inner.id, units: army({ hound: 1 }) } as const;
    expect(march(fast)).toMatch(/lejos/);
    middle.owner = 0;
    expect(march(fast)).toBeNull();
    expect(march({ ...fast, units: army({ hound: 1, imp: 1 }) })).toMatch(/lejos/);
  });

  it("un sector sigue siendo tuyo al dejarlo vacío, y entrar sin defensa lo captura", () => {
    let state = openGame();
    const home = sectorAt(state, 3, 0);
    const middle = sectorAt(state, 2, 0);
    Object.assign(middle, { owner: 1, building: "portal", level: 2 });
    state = act(state, { type: "march", from: home.id, to: middle.id, units: home.units });
    expect(state.sectors[home.id].owner).toBe(0);
    expect(state.sectors[middle.id]).toMatchObject({ owner: 0, building: "portal", level: 2 });
    expect(lastEvent(state, "battle")).toBeUndefined();
  });

  it("los edificios van en su terreno y el Portal permite invocar", () => {
    let state = openGame();
    const sector = Object.assign(sectorAt(state, 2, 0), { owner: 0, terrain: "souls" });
    expect(reasonFor(state, { type: "build", sector: sector.id, building: "altar" })).toMatch(
      /terreno/,
    );
    state = act(state, { type: "build", sector: sector.id, building: "portal" });
    state = act(state, { type: "recruit", sector: sector.id, units: army({ colossus: 1 }) });
    expect(state.sectors[sector.id].units.colossus).toBe(1);
    expect(state.players[0].souls).toBe(14);
  });

  it("Leviatán gira un anillo gratis una vez por turno", () => {
    let state = openGame();
    state.active = 3;
    const twist = { type: "twist", ring: 1, spin: -1 } as const;
    state = act(state, twist);
    expect(state.rotation[1]).toBe(-1);
    expect(state.actionsLeft).toBe(3);
    expect(reasonFor(state, twist)).toMatch(/Ya has girado/);
  });
});

describe("mejoras y edificios especiales", () => {
  it("mejorar tropas gasta una acción y azufre, y no se repite", () => {
    const state = openGame();
    const next = act(state, { type: "train", unit: "hound" });
    expect(next.players[0]).toMatchObject({ elite: ["hound"], dominion: 0 });
    expect(next.players[0].brimstone).toBe(20 - (UNITS.hound.training ?? 0));
    expect(next.actionsLeft).toBe(RULES.actionsPerTurn - 1);
    expect(reasonFor(next, { type: "train", unit: "hound" })).toMatch(/nivel II/);
    next.players[0].brimstone = 0;
    expect(reasonFor(next, { type: "train", unit: "imp" })).toMatch(/azufre/);
    expect(reasonFor(next, { type: "train", unit: "wraith" })).toMatch(/no se mejora/);
  });

  it("un edificio hace efecto al construirlo", () => {
    let state = openGame();
    state.players[0].tech = { war: 0, industry: 2, abyss: 1 };
    const [vein, ruins] = [sectorAt(state, 2, 0), sectorAt(state, 1, 0)];
    Object.assign(vein, { owner: 0, terrain: "brimstone", yield: 1 });
    Object.assign(ruins, { owner: 0, terrain: "ruins", yield: 1 });
    state.sectors[0].owner = 0;
    const { missions } = state.players[0];

    state = act(state, { type: "build", sector: 0, building: "pandemonium" });
    expect(state.actionsLeft).toBe(RULES.actionsPerTurn);
    const before = state.players[0].brimstone;
    state = act(state, { type: "build", sector: vein.id, building: "mine" });
    expect(state.players[0].brimstone).toBe(before - BUILDINGS.mine.cost + RULES.mineYield);
    // Una misión cumplida deja su hueco para la cosecha: el Altar solo da la suya.
    state.players[0].missions = missions.slice(1);
    state = act(state, { type: "build", sector: ruins.id, building: "altar" });
    expect(state.players[0].missions).toHaveLength(missions.length - 1 + RULES.altarMissions);
  });

  it("mejorar un edificio cuesta lo mismo que construirlo y llega hasta el nivel II", () => {
    let state = openGame();
    const { id } = Object.assign(sectorAt(state, 2, 0), { owner: 0, terrain: "souls", yield: 2 });
    const improve = { type: "improve", sector: id } as const;
    expect(reasonFor(state, improve)).toMatch(/no hay edificio/);
    state = act(state, { type: "build", sector: id, building: "mine" });
    state = act(state, improve);
    expect(state.sectors[id].level).toBe(2);
    expect(state.players[0].brimstone).toBe(20 - 2 * BUILDINGS.mine.cost);
    expect(state.players[0].souls).toBe(20 + 2 * RULES.mineYield);
    expect(reasonFor(state, improve)).toMatch(/nivel II/);
    state.sectors[id].owner = 1;
    expect(reasonFor(state, improve)).toMatch(/no es tuyo/);
  });

  it("cada edificio especial solo va en su terreno", () => {
    const special = { altar: "ruins", arena: "bones", forge: "crater" } as const;
    const terrains = ["souls", "brimstone", "ruins", "bones", "crater"] as const;
    const state = openGame();
    state.players[0].tech = { war: 1, industry: 2, abyss: 1 };
    const sector = Object.assign(sectorAt(state, 2, 0), { owner: 0 });
    state.sectors[0].owner = 0;
    for (const [building, home] of Object.entries(special) as [BuildingId, Terrain][]) {
      for (const terrain of terrains) {
        sector.terrain = terrain;
        const reason = reasonFor(state, { type: "build", sector: sector.id, building });
        if (terrain === home) expect(reason, `${building} en ${terrain}`).toBeNull();
        else expect(reason, `${building} en ${terrain}`).toMatch(/terreno/);
      }
      expect(reasonFor(state, { type: "build", sector: 0, building })).toMatch(/terreno/);
    }
    expect(reasonFor(state, { type: "build", sector: sector.id, building: "pandemonium" })).toMatch(
      /terreno/,
    );
    expect(reasonFor(state, { type: "build", sector: 0, building: "pandemonium" })).toBeNull();
  });

  it("un Portal de nivel II abarata Cerberos y Colosos, no Diablillos", () => {
    const state = openGame();
    const { id } = Object.assign(sectorAt(state, 2, 0), {
      owner: 0,
      building: "portal",
      level: 2,
    });
    const units = army({ imp: 1, hound: 1, colossus: 1 });
    const next = act(state, { type: "recruit", sector: id, units });
    expect(next.players[0].souls).toBe(20 - 8);
  });
});

describe("vista y determinismo", () => {
  it("la vista esconde manos, misiones secretas, mazos, semilla y sectores ocultos", () => {
    const state = createGame({ seed: 3 });
    const view = viewFor(state, 1);
    expect(view.players[1].hand).toEqual(state.players[1].hand);
    for (const id of [0, 2, 3])
      expect(view.players[id].hand).toEqual(state.players[id].hand.map(() => null));
    expect(view.players[1].missions).toEqual(state.players[1].missions);
    for (const id of [0, 2, 3]) expect(view.players[id].missions).toEqual([null, null]);
    expect(view.missions).toEqual(state.missions);
    for (const key of ["rng", "deck", "wheelBag", "missionDeck", "missionDiscard"])
      expect(view).not.toHaveProperty(key);
    for (const sector of view.sectors.filter((s) => !s.revealed))
      expect(sector).toMatchObject({ terrain: null, yield: 0, guardian: 0 });
    expect(view.sectors.some((s) => !s.revealed)).toBe(true);
  });

  it("la misma semilla y las mismas acciones dan el mismo estado, también tras pasar por JSON", () => {
    let a = createGame({ seed: 99 });
    let b = createGame({ seed: 99 });
    expect(createGame({ seed: 100 })).not.toEqual(a);
    for (let i = 0; i < 300 && a.winner === null; i++) {
      const options = legalActions(a);
      const action = options[(i * 7919) % options.length];
      a = act(a, action);
      b = act(JSON.parse(JSON.stringify(b)), action);
    }
    expect(b).toEqual(a);
  });

  it("el mazo tiene las copias que dicen los datos", () => {
    const state = createGame({ seed: 1 });
    const all = [...state.deck, ...state.players.flatMap((p) => p.hand)];
    expect(all).toHaveLength(CARD_IDS.reduce((sum, id) => sum + CARDS[id].copies, 0));
  });
});
