import { expect, it } from "vitest";
import { type Action, noUnits, type PlayerId } from "../src/engine/index.ts";
import { guidedMatch, lessonOf } from "../src/ui/guide.ts";
import type { Match } from "../src/ui/storage.ts";
import { advance, rewind } from "../src/ui/turn.ts";
import { handoffTo } from "../src/ui/useMatch.ts";
import { act, sectorAt, settle, startGame } from "./helpers.ts";

const play = (match: Match, action: Action) => advance(match, action, act(match.state, action));

/** La partida guiada, con la primera lección leída y tropas en el sector de al lado. */
function started() {
  const guided = guidedMatch();
  const match = { ...guided, state: settle(guided.state) };
  const from = sectorAt(match.state, 3, 0).id;
  const { id: to } = sectorAt(match.state, 3, 1);
  // Entrar en un sector oculto no se puede deshacer.
  match.state.sectors[to].revealed = true;
  const read: Match = { ...match, guide: ["goal", "sin"] };
  const march: Action = { type: "march", from, to, units: { ...noUnits(), hound: 1 } };
  return { read, marched: play(read, march), to, home: from };
}

it("deshacer devuelve la lección que enseñó la acción, de una en una", () => {
  const { read, marched, to } = started();
  expect(lessonOf(marched.guide ?? [])).toBe("build");
  const built = play(marched, { type: "build", sector: to, building: "mine" });
  expect(lessonOf(built.guide ?? [])).toBe("recruit");

  const once = rewind(built);
  expect(once.state.sectors[to].building).toBeNull();
  expect(once.guide).toEqual(marched.guide);
  const twice = rewind(once);
  expect(twice.guide).toEqual(read.guide);
  expect([twice.past, twice.taught]).toEqual([[], []]);
  expect(rewind(twice)).toBe(twice);
});

it("no quita lo aprendido antes ni lo leído después", () => {
  const { marched, to, home } = started();
  const built = play(marched, { type: "build", sector: to, building: "mine" });
  const again: Action = { type: "march", from: to, to: home, units: { ...noUnits(), hound: 1 } };
  expect(rewind(play(built, again)).guide).toEqual(built.guide);
  const later: Match = { ...built, guide: [...(built.guide ?? []), "spin"] };
  expect(rewind(later).guide).toEqual([...(marched.guide ?? []), "spin"]);
});

it("quien deja la guía a medias puede seguir deshaciendo", () => {
  const { marched, to } = started();
  const alone = play(
    { ...marched, guide: undefined },
    { type: "build", sector: to, building: "mine" },
  );
  const back = rewind(rewind(alone));
  expect(back.guide).toBeUndefined();
  expect(back.past).toEqual([]);
});

it("al acabar el turno se olvida lo que se podía deshacer, no lo aprendido", () => {
  const { marched } = started();
  const ended = play(marched, { type: "endTurn" });
  expect([ended.past, ended.taught]).toEqual([[], []]);
  expect(ended.guide).toEqual(expect.arrayContaining(marched.guide ?? ["falta"]));
  expect(rewind(ended)).toBe(ended);
});

it("si juega la IA y nadie tiene el dispositivo, se le da a la siguiente persona", () => {
  const people = [true, false, true, false];
  const to = (active: PlayerId, holder: PlayerId | null) =>
    handoffTo({ ...startGame({ seed: 3 }), active }, people, holder);
  // Al recargar no se sabe quién mira: ni la IA ni otra persona pueden quedar a la vista.
  expect([to(1, null), to(3, null)]).toEqual([2, 0]);
  expect([to(0, null), to(2, null)]).toEqual([0, 2]);
  // Con el dispositivo en la mano, la IA juega sin pedirlo, y cada persona lo pide en su turno.
  expect([to(1, 0), to(3, 2), to(0, 0)]).toEqual([null, null, null]);
  expect([to(2, 0), to(0, 2)]).toEqual([2, 0]);
});
