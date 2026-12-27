import { describe, expect, it } from "vitest";
import { areAdjacent, neighbors, slotsOf } from "../src/engine/index.ts";
import { act, openGame, sectorAt } from "./helpers.ts";

describe("tablero", () => {
  it("tiene un trono y anillos de 4, 8 y 8 sectores", () => {
    const { sectors } = openGame();
    expect([0, 1, 2, 3].map((ring) => sectors.filter((s) => s.ring === ring).length)).toEqual([
      1, 4, 8, 8,
    ]);
    expect(sectors.every((s, i) => s.id === i)).toBe(true);
  });

  it("da a cada sector los vecinos esperados", () => {
    const state = openGame();
    const degree = (ring: number) => neighbors(state, sectorAt(state, ring, 0)).length;
    expect([0, 1, 2, 3].map(degree)).toEqual([4, 5, 4, 3]);
  });

  it("la vecindad es simétrica con cualquier giro", () => {
    const state = openGame();
    for (let i = -9; i < 9; i++) {
      state.rotation = [0, i, -2 * i, 3 * i];
      for (const a of state.sectors)
        for (const b of state.sectors) {
          expect(areAdjacent(state, a, b)).toBe(areAdjacent(state, b, a));
          if (Math.abs(a.ring - b.ring) === 1) {
            const shared = slotsOf(state, a).some((s) => slotsOf(state, b).includes(s));
            expect(areAdjacent(state, a, b)).toBe(shared);
          }
        }
    }
  });

  it("girar un anillo cambia la vecindad y conserva tropas y edificios", () => {
    const state = openGame();
    state.players[0].hand = ["gear"];
    const home = sectorAt(state, 3, 0);
    const middle = sectorAt(state, 2, 0);
    middle.building = "bastion";
    expect(areAdjacent(state, home, middle)).toBe(true);

    const next = act(state, { type: "card", card: "gear", target: { ring: 2, steps: 1 } });
    expect(next.sectors).toEqual(state.sectors);
    expect(areAdjacent(next, home, middle)).toBe(false);
    expect(areAdjacent(next, home, sectorAt(next, 2, 7))).toBe(true);
  });
});
