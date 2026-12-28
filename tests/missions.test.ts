import { describe, expect, it } from "vitest";
import {
  actionCost,
  type CardTarget,
  type GameState,
  harvestOf,
  legalActions,
  MISSION_IDS,
  MISSIONS,
  type MissionId,
  missionProgress,
  RULES,
  type Sector,
  type Terrain,
} from "../src/engine/index.ts";
import { act, army, lastEvent, openGame, place, reasonFor, sectorAt, withDice } from "./helpers.ts";

/** Reparte misiones concretas y deja las demás en el mazo. */
function deal(state: GameState, open: MissionId[], secret: MissionId[] = []): GameState {
  state.missions = open;
  for (const player of state.players) player.missions = [];
  state.players[0].missions = secret;
  state.missionDeck = MISSION_IDS.filter((id) => !open.includes(id) && !secret.includes(id));
  return state;
}
const pass = (state: GameState, turns = 1): GameState =>
  turns === 0 ? state : pass(act(state, { type: "endTurn" }), turns - 1);
const claim = (mission: MissionId) => ({ type: "claim", mission }) as const;

describe("misiones", () => {
  it("cumplir una pública da su Dominio sin gastar acción, y otra ocupa su sitio", () => {
    const state = deal(openGame(), ["fireTribute", "lands", "middle"]);
    expect(reasonFor(state, claim("lands"))).toMatch(/Todavía no/);
    const next = act(state, claim("fireTribute"));
    expect(next.players[0]).toMatchObject({
      dominion: MISSIONS.fireTribute.dominion,
      brimstone: 20 - MISSIONS.fireTribute.target,
    });
    expect(next.actionsLeft).toBe(RULES.actionsPerTurn);
    expect(next.missions).toHaveLength(RULES.publicMissions);
    expect(next.missions).not.toContain("fireTribute");
    expect(next.missions.slice(0, 2)).toEqual(["lands", "middle"]);
  });

  it("solo se cumple una por turno, o dos con un Pandemónium de nivel II", () => {
    const state = deal(openGame(), ["fireTribute", "soulTribute", "lands"]);
    let next = act(state, claim("fireTribute"));
    expect(reasonFor(next, claim("soulTribute"))).toMatch(/este turno/);
    Object.assign(state.sectors[0], { owner: 0, building: "pandemonium", level: 2 });
    next = act(act(state, claim("fireTribute")), claim("soulTribute"));
    expect(next.players[0].dominion).toBe(4);
  });

  it("las secretas son de su dueño, se reponen en la cosecha y el Altar da una más por nivel", () => {
    const state = deal(openGame(), ["lands", "middle", "inner"], ["fireTribute", "chaos"]);
    expect(reasonFor(pass(state), claim("fireTribute"))).toMatch(/No tienes/);
    Object.assign(sectorAt(state, 2, 0), { owner: 0, building: "altar", level: 2 });
    let next = act(state, claim("fireTribute"));
    expect(next.players[0].missions).toEqual(["chaos"]);
    next = pass(next, 4);
    expect(next.players[0].missions).toHaveLength(RULES.secretMissions + 2);
  });

  it("cambiar una secreta gasta una acción y no dice cuál era", () => {
    const state = deal(openGame(), ["lands", "middle", "inner"], ["veins", "chaos"]);
    const next = act(state, { type: "swap", mission: "veins" });
    expect(next.actionsLeft).toBe(RULES.actionsPerTurn - 1);
    expect(next.players[0].missions).toHaveLength(2);
    expect(next.players[0].missions).not.toContain("veins");
    expect(JSON.stringify(lastEvent(next, "swap"))).not.toContain("veins");
    state.missionDeck = [];
    state.missionDiscard = ["wells"];
    const last = act(state, { type: "swap", mission: "veins" });
    expect(last.players[0].missions).toEqual(["chaos", "wells"]);
  });

  it("si nadie cumple una pública en la ronda se va la más antigua, y si no, se quedan", () => {
    const state = deal(openGame(), ["lands", "middle", "fireTribute"]);
    const quiet = pass(state, 4);
    expect(lastEvent(quiet, "expire").mission).toBe("lands");
    expect(quiet.missions.slice(0, 2)).toEqual(["middle", "fireTribute"]);
    const busy = pass(act(state, claim("fireTribute")), 4);
    expect(busy.missions.slice(0, 2)).toEqual(["lands", "middle"]);
  });

  it("Muralla cuenta Bastiones, y Asedio, los rivales que tienes al lado", () => {
    const state = openGame();
    const progress = (id: MissionId) => missionProgress(state, 0, id);
    for (const index of [0, 1])
      Object.assign(place(sectorAt(state, 1, index), 0, {}), { building: "bastion", level: 1 });
    expect([progress("rampart"), progress("siege")]).toEqual([2, 0]);
    place(sectorAt(state, 2, 2), 0, { imp: 1 });
    place(sectorAt(state, 2, 5), 0, { imp: 1 });
    expect(progress("siege")).toBe(1);
    state.rotation[2] = -1;
    expect(progress("siege")).toBe(1);
    place(sectorAt(state, 2, 1), 1, {});
    place(sectorAt(state, 2, 4), 3, {});
    expect(progress("siege")).toBe(3);
  });

  it("al acabarse el mazo se barajan las usadas", () => {
    const state = deal(openGame(), ["fireTribute", "lands", "middle"]);
    state.missionDeck = [];
    state.missionDiscard = ["chaos"];
    expect(act(state, claim("fireTribute")).missions).toEqual(["lands", "middle", "chaos"]);
  });

  it("mide el tablero: columna, reliquias, corte, hueste y edificios", () => {
    const state = openGame();
    const progress = (id: MissionId) => missionProgress(state, 0, id);
    const inner = place(sectorAt(state, 1, 0), 0, {});
    const middle = place(sectorAt(state, 2, 0), 0, { imp: 4 });
    expect(progress("column")).toBe(3);
    state.rotation[2] = 4;
    expect(progress("column")).toBe(2);
    for (const [sector, terrain] of [
      [inner, "ruins"],
      [middle, "bones"],
      [place(sectorAt(state, 2, 1), 0, { wraith: 1, champion: 1 }), "crater"],
    ] as [typeof inner, Terrain][])
      sector.terrain = terrain;
    expect(progress("relics")).toBe(3);
    expect(progress("host")).toBe(4);
    expect(progress("elites")).toBe(2);
    place(state.sectors[0], 0, { colossus: 2 });
    expect([progress("court"), progress("giants")]).toEqual([2, 2]);
    Object.assign(inner, { building: "altar", level: 2 });
    Object.assign(middle, { building: "arena", level: 1 });
    expect([progress("builder"), progress("temples"), progress("masters")]).toEqual([2, 2, 1]);
    state.players[0].tech = { war: 1, industry: 0, abyss: 2 };
    expect([progress("scholar"), progress("master")]).toEqual([3, 2]);
  });

  it("anota lo hecho en el turno y lo olvida al acabarlo", () => {
    const state = openGame();
    const home = place(sectorAt(state, 3, 0), 0, { colossus: 3 });
    const target = place(sectorAt(state, 2, 0), 1, { imp: 4 });
    Object.assign(target, { building: "mine", level: 1 });
    state.players[1].dominion = 5;
    const march = {
      type: "march",
      from: home.id,
      to: target.id,
      units: army({ colossus: 3 }),
    } as const;
    const won = withDice(state, march, (b) => b.attackerWins);
    expect(won.feats).toMatchObject({ wins: 1, upsets: 1, raids: 1, captures: 1, centerWins: 0 });
    expect(won.feats.kills).toBeGreaterThanOrEqual(2);
    expect(missionProgress(won, 0, "raid")).toBe(1);
    expect(missionProgress(won, 1, "raid")).toBe(0);
    const later = pass(won);
    expect(later.feats).toMatchObject({ wins: 0, kills: 0, captures: 0 });
  });
});

describe("lo que cuenta en el turno", () => {
  /** Baal ataca con tres Colosos desde un sector y gana. */
  const win = (state: GameState, from: Sector, to: Sector) => {
    place(from, 0, { colossus: 3 });
    const units = army({ colossus: 3 });
    const march = { type: "march", from: from.id, to: to.id, units } as const;
    return withDice(state, march, (b) => b.attackerWins).feats;
  };

  it.each([
    [RULES.strongGuardian - 1, 0],
    [RULES.strongGuardian, 1],
  ])("vencer a un guardián de fuerza %i suma %i", (guardian, count) => {
    const state = openGame();
    const to = Object.assign(sectorAt(state, 2, 0), { guardian });
    expect(win(state, sectorAt(state, 3, 0), to)).toMatchObject({ guardians: count, wins: 0 });
  });

  it("vencer a un demonio en el anillo interior o en el Trono cuenta como centro", () => {
    const state = openGame();
    const inner = place(sectorAt(state, 1, 0), 1, { imp: 1 });
    expect(win(state, sectorAt(state, 2, 0), inner)).toMatchObject({ wins: 1, centerWins: 1 });
    const other = openGame();
    const throne = place(other.sectors[0], 1, { imp: 1 });
    expect(win(other, sectorAt(other, 1, 0), throne)).toMatchObject({ wins: 1, centerWins: 1 });
  });

  it("dos cataclismos cumplen Caos, y las cartas rápidas no cuentan", () => {
    let state = deal(openGame(), ["chaos", "lands", "middle"]);
    state.players[0].hand = ["vortex", "vortex", "alchemy"];
    const vortex = { type: "card", card: "vortex", target: { ring: 1, steps: 1 } } as const;
    state = act(act(state, { type: "card", card: "alchemy" }), vortex);
    expect(reasonFor(state, claim("chaos"))).toMatch(/Todavía no/);
    expect(act(act(state, vortex), claim("chaos")).players[0].dominion).toBe(
      MISSIONS.chaos.dominion,
    );
  });

  it("Vértigo suma los pasos de las cartas y de Leviatán, no los de la rueda", () => {
    const state = openGame();
    state.players[0].hand = ["maelstrom", "vortex"];
    const whirl = (from: GameState, card: "maelstrom" | "vortex", target: CardTarget) =>
      missionProgress(act(from, { type: "card", card, target }), 0, "whirl");
    expect(whirl(state, "maelstrom", { steps: -1 })).toBe(3);
    expect(whirl(state, "vortex", { ring: 1, steps: -2 })).toBe(2);
    const leviatan = pass(state, 3);
    const twisted = act(leviatan, { type: "twist", ring: 1, spin: -1 });
    expect(missionProgress(twisted, 3, "whirl")).toBe(1);
    expect(missionProgress(pass(state, 4), 0, "whirl")).toBe(0);
  });

  it("Resistencia cuenta los ataques rechazados hasta el final del turno propio", () => {
    let state = openGame();
    const from = place(sectorAt(state, 3, 0), 0, { imp: 1 });
    const to = place(sectorAt(state, 2, 0), 1, { colossus: 5 });
    const units = army({ imp: 1 });
    state = act(state, { type: "march", from: from.id, to: to.id, units });
    expect(missionProgress(state, 1, "holdout")).toBe(1);
    expect(missionProgress(state, 0, "holdout")).toBe(0);
    state.players[1].missions = ["holdout"];
    state = pass(state);
    const { dominion } = act(state, claim("holdout")).players[1];
    expect(dominion).toBe(MISSIONS.holdout.dominion);
    expect(missionProgress(pass(state), 1, "holdout")).toBe(0);
  });

  it("la tropa que mata Peste cuenta para Matanza", () => {
    const state = openGame();
    state.players[0].hand = ["plague"];
    const { id } = place(sectorAt(state, 2, 0), 1, { imp: 2 });
    const next = act(state, { type: "card", card: "plague", target: { sector: id } });
    expect(missionProgress(next, 0, "slaughter")).toBe(1);
  });
});

describe("tecnologías", () => {
  it("cada rama se investiga en orden, paga azufre y una acción, y acaba en el nivel III", () => {
    let state = openGame();
    for (const level of [1, 2, 3]) {
      state = act(state, { type: "research", branch: "abyss" });
      expect(state.players[0].tech.abyss).toBe(level);
    }
    expect(state.players[0].brimstone).toBe(
      20 - RULES.techCost.reduce((sum: number, cost) => sum + cost, 0),
    );
    expect(state.actionsLeft).toBe(0);
    state.actionsLeft = 1;
    expect(reasonFor(state, { type: "research", branch: "abyss" })).toMatch(/completado/);
  });

  it("un edificio especial necesita su tecnología, pero conquistado funciona sin ella", () => {
    const state = openGame();
    const sector = Object.assign(sectorAt(state, 2, 0), { owner: 0, terrain: "crater" as const });
    const build = { type: "build", sector: sector.id, building: "forge" } as const;
    expect(reasonFor(state, build)).toMatch(/tecnología/);
    state.players[0].tech.industry = 1;
    expect(reasonFor(state, build)).toBeNull();
    Object.assign(sector, { terrain: "ruins", building: "altar", level: 1 });
    const { missions } = pass(state, 4).players[0];
    expect(missions).toHaveLength(RULES.secretMissions + 1);
  });

  it("las tropas especiales necesitan tecnología, y la propia es única", () => {
    const state = openGame();
    state.players[0].souls = 40;
    const { id } = sectorAt(state, 3, 0);
    const recruit = (units: Parameters<typeof army>[0]) =>
      ({ type: "recruit", sector: id, units: army(units) }) as const;
    for (const type of ["wraith", "reaver", "champion"] as const)
      expect(reasonFor(state, recruit({ [type]: 1 }))).toMatch(/tecnología/);
    expect(
      legalActions(state).some((a) => a.type === "recruit" && a.units.wraith + a.units.reaver > 0),
    ).toBe(false);
    state.players[0].tech = { war: 3, industry: 0, abyss: 2 };
    expect(reasonFor(state, recruit({ wraith: 1, reaver: 1 }))).toBeNull();
    expect(reasonFor(state, recruit({ champion: 2 }))).toMatch(/una unidad propia/);
    const next = act(state, recruit({ champion: 1 }));
    expect(reasonFor(next, recruit({ champion: 1 }))).toMatch(/una unidad propia/);
  });

  it("completar una rama deja sin coste de acción lo suyo", () => {
    const state = openGame();
    const { id } = place(sectorAt(state, 3, 0), 0, { imp: 2 });
    const mine = Object.assign(sectorAt(state, 2, 0), { owner: 0, terrain: "souls" as const });
    const march = { type: "march", from: id, to: mine.id, units: army({ imp: 1 }) } as const;
    const build = { type: "build", sector: mine.id, building: "mine" } as const;
    const vortex = { type: "card", card: "vortex", target: { ring: 1, steps: 1 } } as const;
    state.players[0].hand = ["vortex"];
    expect([march, build, vortex].map((a) => actionCost(state, a))).toEqual([1, 1, 1]);
    state.players[0].tech = { war: 3, industry: 3, abyss: 3 };
    state.actionsLeft = 0;
    const next = act(act(act(state, march), build), vortex);
    expect(next.actionsLeft).toBe(0);
    expect(reasonFor(next, march)).toMatch(/acciones/);
  });

  it("un Pandemónium da una acción más al empezar el turno", () => {
    const state = openGame();
    Object.assign(state.sectors[0], { owner: 1, building: "pandemonium", level: 2 });
    expect(pass(state).actionsLeft).toBe(RULES.actionsPerTurn + 1);
  });
});

it("Mammón gana el doble al quemar cartas", () => {
  const state = pass(openGame());
  state.players[0].hand = ["fury"];
  state.players[1].hand = ["fury"];
  const burn = { type: "burn", card: "fury", gain: "souls" } as const;
  const gained = (before: GameState, player: 0 | 1) =>
    act(before, burn).players[player].souls - before.players[player].souls;
  expect(gained(state, 1)).toBe(2);
  expect(gained(pass(state, 3), 0)).toBe(1);
});

describe("tropas especiales", () => {
  it("un Espectro solo cruza sectores ajenos; con Cerberos, solo los propios", () => {
    const state = openGame();
    const from = place(sectorAt(state, 3, 0), 0, { wraith: 1, hound: 1, imp: 1 });
    const middle = place(sectorAt(state, 2, 0), 1, { colossus: 3 });
    const to = sectorAt(state, 1, 0);
    const march = (units: Parameters<typeof army>[0]) =>
      reasonFor(state, { type: "march", from: from.id, to: to.id, units: army(units) });
    expect(march({ wraith: 1 })).toBeNull();
    expect(march({ wraith: 1, hound: 1 })).not.toBeNull();
    expect(march({ wraith: 1, imp: 1 })).not.toBeNull();
    middle.owner = 0;
    expect(march({ wraith: 1, hound: 1 })).toBeNull();
  });

  it("cada unidad propia hace lo suyo", () => {
    const [mammon, belcebu, leviatan] = [1, 2, 3] as const;
    const state = openGame();
    const before = harvestOf(state, mammon).souls;
    place(sectorAt(state, 3, 2), mammon, { champion: 1 });
    expect(harvestOf(state, mammon).souls).toBe(before + 3);

    const nest = place(sectorAt(state, 2, 2), belcebu, { champion: 1 });
    expect(pass(state, 2).sectors[nest.id].units).toEqual(army({ champion: 1, imp: 1 }));
    place(nest, belcebu, { champion: 1, hound: 4 });
    expect(pass(state, 2).sectors[nest.id].units).toEqual(army({ champion: 1, hound: 4 }));

    const swim = place(sectorAt(state, 2, 6), leviatan, { champion: 1, imp: 1 });
    const turn = pass(state, 3);
    const far = sectorAt(turn, 2, 3).id;
    const march = (units: Parameters<typeof army>[0]) =>
      reasonFor(turn, { type: "march", from: swim.id, to: far, units: army(units) });
    expect(march({ champion: 1 })).toBeNull();
    expect(march({ champion: 1, imp: 1 })).not.toBeNull();
  });
});
