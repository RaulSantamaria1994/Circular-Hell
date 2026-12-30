import { describe, expect, it } from "vitest";
import { chooseAction } from "../src/ai/ai.ts";
import {
  type Action,
  decider,
  type GameState,
  legalActions,
  neighbors,
  noUnits,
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
import { act, sectorAt, settle } from "./helpers.ts";

const desk = (state: GameState, change: Partial<Desk> = {}): Desk => ({
  view: viewFor(state, 0),
  myTurn: state.active === 0,
  sector: null,
  ready: false,
  tab: "missions",
  confirming: false,
  ...change,
});

/** Una acción que cumple la lección o lleva a ella, si ahora se puede. La primera marcha, como pide, por el borde. */
const lessonMove = (state: GameState, id: LessonId) =>
  legalActions(viewFor(state, 0)).find(
    (action) =>
      (LESSONS[id].wants?.(state, action) || LESSONS[id].leads?.(state, action)) &&
      (id !== "march" || (action.type === "march" && state.sectors[action.to].ring === 3)),
  );

describe("primera partida guiada", () => {
  it("empieza Baal, con un pozo y un filón al lado y sin guardián", () => {
    const { state, humans, skill } = guidedMatch();
    expect(skill).toBe("easy");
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
      if (mine && !LESSONS[lesson].wants) {
        learned = [...learned, lesson];
        rounds.set(lesson, state.round);
        continue;
      }
      const move = mine ? lessonMove(state, lesson) : undefined;
      const action = move ?? chooseAction(viewFor(state, decider(state)), mine ? "hard" : "easy");
      if (mine) learned = learn(learned, state, action);
      for (const id of learned) if (!rounds.has(id)) rounds.set(id, state.round);
      state = act(state, action);
    }
    expect(learned).toHaveLength(LESSON_IDS.length);
    for (const id of ["march", "build", "recruit", "end"] as const) expect(rounds.get(id)).toBe(1);
    // Aunque en la primera ronda la ataque un demonio, la del guardián llega enseguida.
    expect(rounds.get("battle")).toBeLessThanOrEqual(2);
    // Investigar espera a juntar azufre, y eso depende de cómo vayan las batallas.
    expect(Math.max(...rounds.values())).toBeLessThanOrEqual(6);
  });

  it("da por aprendido lo que se hace antes de tiempo", () => {
    const state = settle(guidedMatch().state);
    const action: Action = { type: "endTurn" };
    const learned = learn(["goal", "sin"], state, action);
    expect(learned).toEqual(["goal", "sin", "end"]);
    expect(lessonOf(learned)).toBe("march");
  });

  it("dice qué tocar e ilumina el sector, y deja de hacerlo al elegirlo", () => {
    const state = settle(guidedMatch().state);
    const home = sectorAt(state, 3, 0);
    expect(promptOf("march", desk(state)).hints).toEqual([home.id]);
    expect(promptOf("march", desk(state, { sector: home, ready: true }))).toEqual({
      now: expect.stringMatching(/iluminado/),
      hints: [],
    });
    const other = sectorAt(state, 3, 2);
    expect(promptOf("march", desk(state, { sector: other }))).toEqual({
      now: expect.stringMatching(/brillan/),
      hints: [home.id],
    });
  });

  it("con tropas listas en otro sector, pide cerrarlo: tocar el que toca las movería", () => {
    const state = settle(guidedMatch().state);
    const other = sectorAt(state, 3, 1);
    expect(promptOf("recruit", desk(state, { sector: other, ready: true }))).toEqual({
      now: expect.stringMatching(/Cierra el sector/),
      hints: [],
    });
  });

  it.each(["march", "battle"] as const)("en %s, sin tropas listas pide añadirlas", (id) => {
    const state = settle(guidedMatch().state);
    const sector = sectorAt(state, 3, 0);
    expect(promptOf(id, desk(state, { sector })).now).toMatch(/añade tropas/);
  });

  it("con una marcha por confirmar, no pide otra cosa", () => {
    const state = settle(guidedMatch().state);
    const sector = sectorAt(state, 3, 0);
    const pending = desk(state, { sector, ready: true, confirming: true });
    expect(promptOf("recruit", pending)).toEqual({
      now: expect.stringMatching(/Confirma/),
      hints: [],
    });
  });

  it.each([
    ["missions", "Misiones"],
    ["cards", "Cartas"],
    ["research", "Tecnología"],
  ] as const)("en %s dice qué pestaña abrir", (id, name) => {
    const state = settle(guidedMatch().state);
    const tab = id === "missions" ? "hand" : "missions";
    expect(promptOf(id, desk(state, { tab })).now).toBe(`Abre ${name}, debajo.`);
    const sector = sectorAt(state, 3, 0);
    expect(promptOf(id, desk(state, { tab, sector })).now).toBe(`Cierra el sector y abre ${name}.`);
  });

  it.each([
    [
      "march",
      /Acaba el turno/,
      (s: GameState) => Object.assign(sectorAt(s, 3, 0).units, noUnits()),
    ],
    ["build", /acaba el turno/, () => {}],
    ["recruit", /acaba el turno/, (s: GameState) => Object.assign(s.players[0], { souls: 0 })],
    ["research", /Acaba el turno/, (s: GameState) => Object.assign(s.players[0], { brimstone: 0 })],
    ["claim", /Todavía no.*Llevas/, () => {}],
  ] as const)("si %s no se puede, dice qué hacer", (id, advice, prepare) => {
    const state = settle(guidedMatch().state);
    prepare(state);
    expect(promptOf(id, desk(state)).now).toMatch(advice);
    state.actionsLeft = 0;
    expect(promptOf(id, desk(state)).now).toMatch(/caba(r)? el turno|Acabar turno/);
    state.active = 1;
    expect(promptOf(id, desk(state)).now).toMatch(/rivales/);
  });

  it("no cuenta más avance del que pide una misión", () => {
    const state = settle(guidedMatch().state);
    state.players[0].souls = 11;
    expect(promptOf("missions", desk(state)).now).toBe(
      "La que tienes más cerca es Tributo de almas. Paga 10 almas. Ya la tienes lista.",
    );
  });
});
