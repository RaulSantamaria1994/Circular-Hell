import { describe, expect, it } from "vitest";
import { chooseAction } from "../src/ai/ai.ts";
import { overlooks, SKILLS } from "../src/ai/skill.ts";
import { createGame, decider, legalActions, viewFor } from "../src/engine/index.ts";
import { act } from "./helpers.ts";

describe("niveles de la IA", () => {
  it.each(SKILLS)(
    "en %s termina la partida y con la misma vista elige lo mismo",
    (skill) => {
      let state = createGame({ seed: 5 });
      while (state.winner === null) {
        const view = viewFor(state, decider(state));
        const action = chooseAction(view, skill);
        expect(chooseAction(structuredClone(view), skill)).toEqual(action);
        state = act(state, action);
      }
    },
    30_000,
  );

  it("cuanto más bajo es el nivel, más pasa por alto; en el más alto, nada", () => {
    const view = viewFor(createGame({ seed: 5 }), 0);
    const missed = (skill: (typeof SKILLS)[number]) =>
      legalActions(view).filter((action) => overlooks(view, action, skill));
    expect(missed("hard")).toEqual([]);
    expect(missed("normal").length).toBeGreaterThan(0);
    // Lo que no ve en un nivel tampoco lo ve en otro más bajo.
    expect(missed("easy")).toEqual(expect.arrayContaining(missed("normal")));
    expect(missed("easy").length).toBeGreaterThan(missed("normal").length);
  });

  it("en el más alto gana a tres en el más bajo, desde cualquier asiento", {
    timeout: 60_000,
  }, () => {
    const wins = [0, 1, 2, 3].map((lone) => {
      let state = createGame({ seed: 40 + lone });
      while (state.winner === null) {
        const id = decider(state);
        state = act(state, chooseAction(viewFor(state, id), id === lone ? "hard" : "easy"));
      }
      return state.winner === lone;
    });
    expect(wins.filter(Boolean).length).toBeGreaterThanOrEqual(3);
  });
});
