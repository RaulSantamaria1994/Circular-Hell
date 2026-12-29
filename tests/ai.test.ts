import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { chooseAction } from "../src/ai/ai.ts";
import {
  buildingFits,
  CARD_IDS,
  CARDS,
  type CardId,
  countUnits,
  createGame,
  decider,
  type GameState,
  legalActions,
  MISSION_IDS,
  MISSIONS,
  type MissionId,
  RULES,
  UNIT_TYPES,
  type Units,
  viewFor,
} from "../src/engine/index.ts";
import { act, army, openGame, place, sectorAt } from "./helpers.ts";

const deckSize = CARD_IDS.reduce((sum, id) => sum + CARDS[id].copies, 0);

function checkInvariants(state: GameState) {
  const cards =
    state.deck.length +
    state.discard.length +
    state.players.reduce((sum, p) => sum + p.hand.length, 0);
  expect(cards).toBe(deckSize);
  const missions = [
    ...state.missions,
    ...state.missionDeck,
    ...state.missionDiscard,
    ...state.players.flatMap((p) => p.missions),
  ];
  expect([...missions].sort()).toEqual([...MISSION_IDS].sort());
  expect(state.missions).toHaveLength(RULES.publicMissions);
  for (const player of state.players) {
    const champions = state.sectors.filter((s) => s.owner === player.id && s.units.champion > 0);
    expect(champions.length).toBeLessThanOrEqual(1);
    expect(player.souls).toBeGreaterThanOrEqual(0);
    expect(player.brimstone).toBeGreaterThanOrEqual(0);
    expect(player.hand.length).toBeLessThanOrEqual(RULES.handLimit);
    expect(state.sectors.find((s) => s.home === player.id)?.owner).toBe(player.id);
  }
  for (const sector of state.sectors) {
    expect(countUnits(sector.units)).toBeLessThanOrEqual(RULES.stackLimit);
    expect(UNIT_TYPES.every((type) => sector.units[type] >= 0)).toBe(true);
    expect(sector.level > 0).toBe(sector.building !== null);
    expect(sector.level).toBeLessThanOrEqual(2);
    if (sector.building) expect(buildingFits(sector, sector.building)).toBe(true);
    if (sector.owner === null) expect(countUnits(sector.units)).toBe(0);
    if (sector.owner !== null) expect([sector.revealed, sector.guardian]).toEqual([true, 0]);
  }
  for (const ring of [1, 2, 3]) {
    const indexes = state.sectors.filter((s) => s.ring === ring).map((s) => s.index);
    expect(new Set(indexes).size).toBe(indexes.length);
  }
}

function play(seed: number, isSmart: (player: number) => boolean, check = false) {
  let state = createGame({ seed });
  let noise = seed + 1;
  for (let step = 0; state.winner === null; step++) {
    if (step > 5000) throw new Error("La partida no termina.");
    const player = decider(state);
    if (isSmart(player)) state = act(state, chooseAction(viewFor(state, player)));
    else {
      const options = legalActions(state);
      noise = (Math.imul(noise, 1103515245) + 12345) >>> 0;
      state = act(state, options[(noise >>> 8) % options.length]);
    }
    if (check) checkInvariants(state);
  }
  return state;
}

describe("IA", () => {
  it("juega partidas completas sin romper los límites del estado", () => {
    for (let seed = 1; seed <= 4; seed++)
      expect(play(seed, () => true, true).winner).not.toBeNull();
  }, 30_000);

  it("el motor aguanta partidas al azar", () => {
    for (let seed = 1; seed <= 6; seed++)
      expect(play(seed, () => false, true).winner).not.toBeNull();
  }, 30_000);

  it("gana a tres rivales que juegan al azar desde cualquier asiento", () => {
    let wins = 0;
    for (let seed = 0; seed < 12; seed++)
      if (play(seed, (p) => p === seed % 4).winner === seed % 4) wins++;
    expect(wins).toBeGreaterThanOrEqual(11);
  }, 30_000);
});

describe("la IA con Grieta", () => {
  /** Baal solo puede jugar Grieta con los Diablillos del anillo medio. */
  function riftGame(open: MissionId[], imps: number) {
    const state = openGame();
    for (const player of state.players) player.missions = [];
    state.missions = open;
    Object.assign(state.players[0], { hand: ["rift"], souls: 0, brimstone: 2 });
    Object.assign(state, { actionsLeft: 1, round: 5 });
    for (const sector of state.sectors) if (sector.home === 0) place(sector, 0, {});
    place(sectorAt(state, 2, 0), 0, { imp: imps });
    return state;
  }
  const choose = (state: GameState) => chooseAction(viewFor(state, 0));

  it("no lanza un ataque imposible para cumplir una misión", () => {
    const state = riftGame(["raid"], 1);
    const mine = place(sectorAt(state, 2, 4), 1, { colossus: 3 });
    Object.assign(mine, { building: "mine", level: 1 });
    expect(choose(state)).not.toMatchObject({ type: "card", card: "rift" });
  });

  it("junta dos ejércitos propios si con eso cumple una misión", () => {
    const state = riftGame(["host"], 3);
    place(sectorAt(state, 2, 4), 0, { imp: 2 });
    expect(choose(state)).toMatchObject({ type: "card", card: "rift" });
  });
});

describe("la IA al construir", () => {
  /** Baal, con una acción, un filón y la misión Tributo de fuego. */
  function mineGame(brimstone: number) {
    const state = openGame();
    for (const player of state.players) Object.assign(player, { missions: [], hand: [] });
    state.missions = ["wells", "chaos", "rampart"];
    state.players[0].missions = ["fireTribute"];
    Object.assign(state.players[0], { souls: 0, brimstone });
    Object.assign(state, { actionsLeft: 1, round: 5 });
    for (const sector of state.sectors) if (sector.home === 0) place(sector, 0, {});
    const vein = place(sectorAt(state, 2, 0), 0, {});
    Object.assign(vein, { terrain: "brimstone", yield: 1 });
    return { vein, action: chooseAction(viewFor(state, 0)) };
  }

  it("cuenta lo que da la Mina al momento: no le quita un Tributo que ya podía pagar", () => {
    const { vein, action } = mineGame(MISSIONS.fireTribute.target);
    expect(action).toEqual({ type: "build", sector: vein.id, building: "mine" });
  });
});

describe("la IA al defenderse", () => {
  /** Mammón, con una sola carta y sin edificios, elige qué hace ante un ataque de Belcebú. */
  function defend(card: CardId, attack: Partial<Units>, mission: MissionId | null) {
    const state = openGame();
    for (const player of state.players) player.missions = [];
    state.missions = ["wells", "veins", "lands"];
    if (mission) state.players[1].missions = [mission];
    Object.assign(state.players[1], { hand: [card], souls: 1 });
    state.active = 2;
    const from = place(sectorAt(state, 3, 2), 2, attack);
    const to = place(sectorAt(state, 3, 1), 1, { imp: 1 });
    Object.assign(from, { home: null, terrain: "brimstone", yield: 1 });
    Object.assign(to, { terrain: "brimstone", yield: 1 });
    const units = army(attack);
    const battle = act(state, { type: "march", from: from.id, to: to.id, units });
    return chooseAction(viewFor(battle, 1));
  }

  it("guarda Represalia si ataca una sola tropa, que no puede morir", () => {
    expect(defend("revenge", { colossus: 1 }, null)).toMatchObject({ card: null });
    expect(defend("revenge", { colossus: 4 }, null)).toMatchObject({ card: "revenge" });
  });

  it("pelea más por un sector si rechazar el ataque cumple Resistencia", () => {
    const attack = { imp: 1, hound: 1 };
    expect(defend("ambush", attack, null)).toMatchObject({ card: null });
    expect(defend("ambush", attack, "holdout")).toMatchObject({ card: "ambush" });
  });
});

it("la IA no juega Rueda trucada por robar cartas que no le caben", () => {
  const state = openGame();
  for (const sector of state.sectors) if (sector.home !== null) sector.units = army({});
  for (const player of state.players) player.missions = [];
  const others: CardId[] = ["fury", "smash", "curse", "loaded", "swarm"];
  Object.assign(state.players[0], { hand: ["clock", ...others], souls: 0, brimstone: 1 });
  state.actionsLeft = 1;
  expect(chooseAction(viewFor(state, 0))).not.toMatchObject({ type: "card", card: "clock" });
});

describe("motor", () => {
  it("no usa azar ni hora del sistema", () => {
    for (const file of readdirSync("src/engine"))
      expect(readFileSync(`src/engine/${file}`, "utf8")).not.toMatch(/Math\.random|Date\.|crypto/);
  });
});
