import { describe, expect, it } from "vitest";
import { chooseAction } from "../src/ai/ai.ts";
import {
  type Action,
  decider,
  type GameState,
  legalActions,
  neighbors,
  viewFor,
} from "../src/engine/index.ts";
import {
  type Desk,
  guidedMatch,
  LESSON_IDS,
  LESSONS,
  type LessonId,
  learn,
  lessonOf,
  promptOf,
} from "../src/ui/guide.ts";
import { act, sectorAt } from "./helpers.ts";

const desk = (state: GameState, change: Partial<Desk> = {}): Desk => ({
  view: viewFor(state, 0),
  myTurn: state.active === 0,
  sector: null,
  tab: "missions",
  confirming: false,
  ...change,
});

/** Una acción que cumple la lección, si ahora se puede. */
const lessonMove = (state: GameState, id: LessonId) =>
  legalActions(viewFor(state, 0)).find((action) => LESSONS[id].wants?.(state, action));

describe("primera partida guiada", () => {
  it("empieza Baal, con un pozo y un filón al lado y sin guardián", () => {
    const { state, humans } = guidedMatch();
    expect([state.active, state.players[0].faction, humans]).toEqual([
      0,
      "baal",
      [true, false, false, false],
    ]);
    const near = neighbors(state, sectorAt(state, 3, 0)).filter((s) => s.ring === 3);
    expect(near.map((s) => s.terrain).sort()).toEqual(["brimstone", "souls"]);
    expect(near.map((s) => s.guardian)).toEqual([0, 0]);
  });

  it("quien la sigue completa todas las lecciones, y las del primer turno, en el primer turno", () => {
    let { state, guide: learned = [] } = guidedMatch();
    const rounds = new Map<LessonId, number>();
    while (state.winner === null) {
      const lesson = lessonOf(learned);
      if (!lesson) break;
      const mine = decider(state) === 0;
      if (mine && !state.battle && !LESSONS[lesson].wants) {
        learned = [...learned, lesson];
        rounds.set(lesson, state.round);
        continue;
      }
      const move = mine && !state.battle ? lessonMove(state, lesson) : undefined;
      const action = move ?? chooseAction(viewFor(state, decider(state)));
      if (mine) learned = learn(learned, state, action);
      for (const id of learned) if (!rounds.has(id)) rounds.set(id, state.round);
      state = act(state, action);
    }
    expect(learned).toHaveLength(LESSON_IDS.length);
    for (const id of ["march", "build", "recruit", "end"] as const) expect(rounds.get(id)).toBe(1);
    expect(Math.max(...rounds.values())).toBeLessThanOrEqual(5);
  });

  it("da por aprendido lo que se hace antes de tiempo", () => {
    const { state } = guidedMatch();
    const action: Action = { type: "endTurn" };
    const learned = learn(["goal"], state, action);
    expect(learned).toEqual(["goal", "end"]);
    expect(lessonOf(learned)).toBe("march");
  });

  it("que te ataquen no enseña a atacar", () => {
    const { state } = guidedMatch();
    expect(learn([], state, { type: "battleCard", card: null })).toEqual([]);
  });

  it("dice qué tocar e ilumina el sector, y deja de hacerlo al elegirlo", () => {
    const { state } = guidedMatch();
    const home = sectorAt(state, 3, 0);
    expect(promptOf("march", desk(state)).hints).toEqual([home.id]);
    expect(promptOf("march", desk(state, { sector: home })).hints).toEqual([]);
    const other = sectorAt(state, 3, 2);
    expect(promptOf("march", desk(state, { sector: other }))).toMatchObject({
      now: expect.stringMatching(/brillan/),
      hints: [home.id],
    });
  });

  it("si no se puede, dice qué hacer", () => {
    const { state } = guidedMatch();
    state.players[0].brimstone = 0;
    expect(promptOf("research", desk(state)).now).toMatch(/Quema una carta/);
    state.actionsLeft = 0;
    expect(promptOf("research", desk(state)).now).toMatch(/Acabar turno/);
    state.active = 1;
    expect(promptOf("research", desk(state)).now).toMatch(/rivales/);
  });
});
