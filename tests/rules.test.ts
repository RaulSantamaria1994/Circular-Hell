import { describe, expect, it } from "vitest";
import {
  type Action,
  areAdjacent,
  CARD_IDS,
  CARDS,
  countUnits,
  createGame,
  harvestOf,
  legalActions,
  RULES,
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

  it("la cosecha suma ciudadela, sectores, minas, trono y altares", () => {
    const state = openGame();
    const base = harvestOf(state, 0);
    expect(base).toEqual({
      souls: RULES.citadelSouls,
      brimstone: RULES.citadelBrimstone,
      cards: 1,
      dominion: 0,
    });
    Object.assign(sectorAt(state, 2, 0), {
      terrain: "souls",
      yield: 3,
      owner: 0,
      building: "mine",
    });
    Object.assign(sectorAt(state, 1, 0), {
      terrain: "ruins",
      yield: 1,
      owner: 0,
      building: "altar",
    });
    state.sectors[0].owner = 0;
    expect(harvestOf(state, 0)).toEqual({
      souls: base.souls + 6,
      brimstone: base.brimstone,
      cards: 2,
      dominion: RULES.throneDominion + RULES.altarDominion,
    });
  });

  it("solo hay tres acciones por turno, y Frenesí da una más", () => {
    let state = openGame();
    state.players[0].hand = ["frenzy"];
    for (let i = 0; i < 3; i++) state = act(state, { type: "offering" });
    expect(reasonFor(state, { type: "offering" })).toMatch(/acciones/);
    state = act(state, { type: "card", card: "frenzy" });
    expect(reasonFor(state, { type: "offering" })).toBeNull();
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
      { type: "battleCard", card: null },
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
    state.players[0].upgrades = ["wings"];
    expect(march({ ...fast, units: army({ hound: 1, imp: 1 }) })).toBeNull();
  });

  it("un sector sigue siendo tuyo al dejarlo vacío, y entrar sin defensa lo captura", () => {
    let state = openGame();
    const home = sectorAt(state, 3, 0);
    const middle = sectorAt(state, 2, 0);
    Object.assign(middle, { owner: 1, building: "portal" });
    state = act(state, { type: "march", from: home.id, to: middle.id, units: home.units });
    expect(state.sectors[home.id].owner).toBe(0);
    expect(state.sectors[middle.id]).toMatchObject({ owner: 0, building: "portal" });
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

describe("cartas", () => {
  it("una mejora da Dominio, se queda y no se repite", () => {
    let state = openGame();
    state.players[0].hand = ["claws", "claws"];
    state = act(state, { type: "card", card: "claws" });
    expect(state.players[0]).toMatchObject({ dominion: 1, upgrades: ["claws"], hand: ["claws"] });
    expect(reasonFor(state, { type: "card", card: "claws" })).toMatch(/Ya tienes/);
    state = act(state, { type: "burn", card: "claws", gain: "souls" });
    expect(state.players[0].hand).toEqual([]);
  });

  it("Seísmo destruye, Falla intercambia y Grieta traslada un ejército", () => {
    let state = openGame();
    state.players[0].hand = ["quake", "fault", "rift"];
    const [a, b] = [sectorAt(state, 2, 1), sectorAt(state, 2, 5)];
    a.building = "bastion";
    state = act(state, { type: "card", card: "quake", target: { sector: a.id } });
    expect(state.sectors[a.id].building).toBeNull();
    state = act(state, { type: "card", card: "fault", target: { sector: a.id, sector2: b.id } });
    expect([state.sectors[a.id].index, state.sectors[b.id].index]).toEqual([5, 1]);
    const home = sectorAt(state, 3, 0);
    const far = sectorAt(state, 3, 3);
    state = act(state, {
      type: "card",
      card: "rift",
      target: { sector: home.id, sector2: far.id },
    });
    expect(state.sectors[far.id]).toMatchObject({ owner: 0, units: { imp: 2, hound: 1 } });
    expect(countUnits(state.sectors[home.id].units)).toBe(0);
  });

  it("baraja los descartes al agotarse el mazo y respeta el límite de mano", () => {
    let state = openGame();
    Object.assign(state, { deck: ["gear"], discard: ["fury", "smash"] });
    state = act(state, { type: "offering" });
    expect(state.players[0].hand).toHaveLength(2);
    expect(state.discard).toEqual([]);
    Object.assign(state, { deck: [], discard: [] });
    state = act(state, { type: "offering" });
    expect(state.players[0].hand).toHaveLength(2);
    state.deck = Array(9).fill("gear");
    state.players[0].hand = Array(5).fill("fury");
    state = act(state, { type: "offering" });
    expect(state.players[0].hand).toHaveLength(RULES.handLimit);
  });
});

describe("vista y determinismo", () => {
  it("la vista esconde manos, mazo, semilla y sectores ocultos", () => {
    const state = createGame({ seed: 3 });
    const view = viewFor(state, 1);
    expect(view.players[1].hand).toEqual(state.players[1].hand);
    for (const id of [0, 2, 3])
      expect(view.players[id].hand).toEqual(state.players[id].hand.map(() => null));
    for (const key of ["rng", "deck", "wheelBag"]) expect(view).not.toHaveProperty(key);
    for (const sector of view.sectors.filter((s) => !s.revealed))
      expect(sector).toMatchObject({ terrain: null, yield: 0, guardian: 0 });
    expect(view.sectors.some((s) => !s.revealed)).toBe(true);
  });

  it("no se puede inferir el azar de una carta de ataque sin resolver", () => {
    let state = openGame();
    const home = sectorAt(state, 3, 0);
    const middle = place(sectorAt(state, 2, 0), 1, { imp: 1 });
    state.players[0].hand = ["fury"];
    state.players[1].hand = ["gear"];
    state = act(state, { type: "march", from: home.id, to: middle.id, units: army({ hound: 1 }) });
    state = act(state, { type: "battleCard", card: "fury" });
    expect(viewFor(state, 0).battle?.attackCard).toBe("fury");
    expect(viewFor(state, 1).battle?.attackCard).toBeNull();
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
