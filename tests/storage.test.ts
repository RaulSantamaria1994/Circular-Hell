import { describe, expect, it } from "vitest";
import { createGame } from "../src/engine/index.ts";
import { type Match, parseMatch } from "../src/ui/storage.ts";

const saved = (): Match => ({
  state: createGame({ seed: 3 }),
  humans: [true, false, false, true],
  skill: "normal",
});

describe("partida guardada", () => {
  it("vuelve igual que se guardó", () => {
    const match = saved();
    expect(parseMatch(JSON.stringify(match))).toEqual(match);
  });

  it("una partida de antes de los niveles sigue en el más alto", () => {
    const { skill, ...old } = saved();
    expect(parseMatch(JSON.stringify(old))).toEqual({ ...old, skill: "hard" });
  });

  it("guarda el nivel de la IA y rechaza uno que no existe", () => {
    const match: Match = { ...saved(), skill: "easy" };
    expect(parseMatch(JSON.stringify(match))).toEqual(match);
    expect(parseMatch(JSON.stringify({ ...match, skill: "brutal" }))).toBeNull();
  });

  it("una guiada vuelve con lo aprendido", () => {
    const match = { ...saved(), guide: ["goal", "march"] };
    expect(parseMatch(JSON.stringify(match))).toEqual(match);
    expect(parseMatch(JSON.stringify({ ...match, guide: "goal" }))).toBeNull();
  });

  it.each([
    ["nada guardado", null],
    ["texto vacío", ""],
    ["texto cortado", JSON.stringify(saved()).slice(0, 200)],
    ["otro contenido", '{"hola":1}'],
    ["un valor suelto", "null"],
  ])("se ignora: %s", (_, text) => {
    expect(parseMatch(text)).toBeNull();
  });

  it("se ignora si es de otra versión o ya terminó", () => {
    const old = saved();
    (old.state as { version: number }).version = -1;
    expect(parseMatch(JSON.stringify(old))).toBeNull();
    const finished = saved();
    finished.state.winner = 0;
    expect(parseMatch(JSON.stringify(finished))).toBeNull();
  });
});
