import { describe, expect, it } from "vitest";
import { chooseAction } from "../src/ai/ai.ts";
import {
  type Action,
  applyAction,
  countUnits,
  decider,
  type GameState,
  harvestOf,
  UNIT_TYPES,
  viewFor,
} from "../src/engine/index.ts";
import { placeOf, siegeOf, spotOf } from "../src/ui/boardLayout.ts";
import { FLIGHT, showOf } from "../src/ui/motion.ts";
import { act, army, openGame, sectorAt, startGame } from "./helpers.ts";

/** Lo que se mueve al hacer una acción. */
function after(state: GameState, action: Action) {
  const next = act(state, action);
  const last = state.events.at(-1)?.id ?? 0;
  const view = viewFor(next, 0);
  return {
    next,
    view,
    show: showOf(
      view,
      next.events.filter(({ id }) => id > last),
    ),
  };
}

describe("lo que se mueve en el tablero", () => {
  it("una marcha va de un sector al otro, y la ficha de allí espera", () => {
    const state = openGame();
    const home = sectorAt(state, 3, 0);
    const near = sectorAt(state, 2, 0);
    home.units = army({ imp: 3, hound: 1 });
    const { view, show } = after(state, {
      type: "march",
      from: home.id,
      to: near.id,
      units: army({ imp: 2 }),
    });
    expect(show.moving).toEqual([
      {
        player: 0,
        unit: "imp",
        count: 2,
        from: spotOf(view, home.id, "imp"),
        to: spotOf(view, near.id, "imp"),
        at: 0,
      },
    ]);
    expect(show.landing.get(near.id)).toEqual({ types: ["imp"], at: FLIGHT });
    expect(show.taken.get(near.id)).toBe(FLIGHT);
  });

  it("si ya había tropas de ese tipo, su ficha no desaparece", () => {
    const state = openGame();
    const home = sectorAt(state, 3, 0);
    const near = sectorAt(state, 2, 0);
    home.units = army({ imp: 2, hound: 1 });
    near.owner = 0;
    near.units = army({ imp: 1 });
    const { show } = after(state, {
      type: "march",
      from: home.id,
      to: near.id,
      units: army({ imp: 1, hound: 1 }),
    });
    expect(show.landing.get(near.id)?.types).toEqual(["hound"]);
  });

  it("quien ataca espera al borde, y al acabar entra o vuelve sin sus bajas", () => {
    const seen = new Set<boolean>();
    for (let seed = 1; seed < 40 && seen.size < 2; seed++) {
      const state = openGame(seed);
      const home = sectorAt(state, 3, 0);
      const near = sectorAt(state, 2, 0);
      home.units = army({ imp: 2, colossus: 2 });
      near.owner = 1;
      near.units = army({ colossus: 2, hound: 1 });
      const units = army({ imp: 2, colossus: 2 });
      const march = after(state, { type: "march", from: home.id, to: near.id, units });
      const border = siegeOf(march.view, home.id, near.id, ["imp", "colossus"], "imp");
      expect(march.show.moving[0].to).toEqual(border);
      expect(march.show.landing.size).toBe(0);
      expect(march.show.siege).toBe(true);

      let now = march.next;
      let end = march;
      while (now.battle) {
        const action = chooseAction(viewFor(now, decider(now)), "hard");
        end = after(now, action);
        now = end.next;
      }
      const battle = now.events.findLast((event) => event.type === "battle");
      if (battle?.type !== "battle") throw new Error("sin batalla");
      seen.add(battle.attackerWins);
      const { moving, siege } = end.show;
      expect(siege).toBe(false);
      const total = (list: typeof moving) => list.reduce((sum, { count }) => sum + count, 0);
      expect(total(moving.filter(({ to }) => to === null))).toBe(
        countUnits(battle.attack.losses) + countUnits(battle.defense.losses),
      );
      const alive = moving.filter(({ to }) => to !== null);
      expect(total(alive)).toBe(4 - countUnits(battle.attack.losses));
      const goal = battle.attackerWins ? near.id : home.id;
      for (const { unit, to } of alive) if (unit) expect(to).toEqual(spotOf(end.view, goal, unit));
      expect(end.show.taken.has(near.id)).toBe(battle.attackerWins);
    }
    expect(seen.size).toBe(2);
  });

  it("un sector oculto acaba de darse la vuelta antes de que la batalla lo tape", () => {
    const enter = (guardian: number) => {
      const state = openGame();
      const home = sectorAt(state, 3, 0);
      const near = sectorAt(state, 2, 0);
      home.units = army({ imp: 3 });
      Object.assign(near, { revealed: false, guardian });
      const { show } = after(state, {
        type: "march",
        from: home.id,
        to: near.id,
        units: army({ imp: 3 }),
      });
      return show.flipped.get(near.id);
    };
    expect(enter(0)).toBe(FLIGHT);
    expect(enter(2)).toBe(FLIGHT - 260);
  });

  it("la cosecha sale de los sectores que la dan, y solo para quien mira", () => {
    const state = openGame();
    const show = (viewer: 0 | 1) =>
      showOf(viewFor(state, viewer), [
        { id: 999, type: "harvest", player: 0, souls: 3, brimstone: 1, cards: 0, dominion: 0 },
      ]);
    expect(show(1).loot).toEqual([]);
    const home = state.sectors.find(({ owner }) => owner === 0);
    expect(show(0).loot).toEqual([
      { sector: home?.id, resource: "souls" },
      { sector: home?.id, resource: "brimstone" },
    ]);
  });

  it("en una partida entera, todo acaba en la ficha que enseña el tablero", () => {
    let state = startGame({ seed: 11 });
    const kinds = new Set<string>();
    for (let step = 0; step < 260 && state.winner === null; step++) {
      const viewer = decider(state);
      const result = applyAction(state, chooseAction(viewFor(state, viewer), "normal"));
      if (!result.ok) throw new Error(result.reason);
      const last = state.events.at(-1)?.id ?? 0;
      state = result.state;
      const view = viewFor(state, viewer);
      const show = showOf(
        view,
        state.events.filter(({ id }) => id > last),
      );
      for (const { from, to, at } of show.moving) {
        kinds.add(to ? "va" : "cae");
        for (const value of [...from, ...(to ?? []), at]) expect(Number.isFinite(value)).toBe(true);
      }
      for (const [id, { types }] of show.landing)
        for (const type of types) {
          kinds.add("llega");
          expect(view.sectors[id].units[type]).toBeGreaterThan(0);
          expect(show.moving.map(({ to }) => to)).toContainEqual(spotOf(view, id, type));
        }
      for (const id of show.flipped.keys()) {
        kinds.add("descubre");
        expect(view.sectors[id].revealed).toBe(true);
      }
      for (const id of show.built.keys()) {
        kinds.add("construye");
        expect(view.sectors[id].building).not.toBeNull();
      }
      if (show.loot.length > 0) {
        kinds.add("cosecha");
        const { souls, brimstone } = harvestOf(view, view.viewer);
        expect(souls + brimstone).toBeGreaterThan(0);
      }
    }
    expect([...kinds].sort()).toEqual(
      ["cae", "construye", "cosecha", "descubre", "llega", "va"].sort(),
    );
  }, 20_000);
});

it("girar un anillo lleva cada ficha con su sector", () => {
  const state = openGame();
  const sector = sectorAt(state, 2, 0);
  sector.units = army({ imp: 1 });
  const before = placeOf(sector, 0).center;
  state.rotation[2] = 8;
  const [x, y] = placeOf(sector, 8).center;
  expect(x).toBeCloseTo(before[0]);
  expect(y).toBeCloseTo(before[1]);
  // Las fichas de un sector no se pisan: miden 66 y encogen con él.
  sector.units = army({ imp: 1, colossus: 1, hound: 1 });
  for (let steps = 0; steps < 8; steps++) {
    state.rotation[2] = steps;
    const spots = UNIT_TYPES.map((type) => spotOf(viewFor(state, 0), sector.id, type));
    for (const [i, [ax, ay]] of spots.entries())
      for (const [bx, by] of spots.slice(i + 1))
        expect(Math.hypot(ax - bx, ay - by)).toBeGreaterThan(50);
  }
});
