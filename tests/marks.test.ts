import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { type Effect, type GameState, viewFor } from "../src/engine/index.ts";
import { Board } from "../src/ui/Board.tsx";
import { openGame, sectorAt } from "./helpers.ts";

/** Dónde quedan los centros de las insignias de las cartas en curso. */
function badges(state: GameState, preview = new Map<number, number>()) {
  const board = createElement(Board, {
    view: viewFor(state, 0),
    selected: null,
    targets: new Map(),
    preview,
  });
  const html = renderToStaticMarkup(board);
  return [...html.matchAll(/class="badge[^"]*" transform="translate\(([^ ]+) ([^)]+)\)"/g)].map(
    ([, x, y]) => [Number(x), Number(y)],
  );
}

it("al preparar un giro, las marcas van con su anillo como si ya hubiera girado", () => {
  const state = openGame();
  const [a, b, c] = [0, 1, 4].map((index) => sectorAt(state, 2, index).id);
  const marks: Effect[] = [
    { player: 0, card: "chain", sectors: [a, b] },
    { player: 0, card: "bridge", sectors: [a, c] },
    { player: 0, card: "anchor", ring: 2 },
    { player: 0, card: "eclipse", ring: 2 },
    { player: 0, card: "truce", sector: a },
  ];
  for (const effect of marks) {
    state.effects = [effect];
    state.rotation = [0, 0, 0, 0];
    const still = badges(state);
    const shown = badges(state, new Map([[2, 1]]));
    state.rotation = [0, 0, 1, 0];
    expect(still).toHaveLength(1);
    expect(shown, effect.card).toEqual(badges(state));
    expect(shown, effect.card).not.toEqual(still);
  }
});

it("la insignia de un Puente entre sectores lejanos no cae sobre el Trono ni otro anillo", () => {
  const state = openGame();
  const INNER = { 1: 110, 2: 228, 3: 358 };
  for (const ring of [1, 2, 3] as const)
    for (const [from, to] of ring === 1
      ? [[0, 2]]
      : [
          [0, 2],
          [0, 3],
          [0, 4],
          [6, 1],
        ]) {
      const sectors: [number, number] = [
        sectorAt(state, ring, from).id,
        sectorAt(state, ring, to).id,
      ];
      state.effects = [{ player: 0, card: "bridge", sectors }];
      const [[x, y]] = badges(state);
      expect(Math.hypot(x, y)).toBeCloseTo(INNER[ring] + 14);
    }
});
