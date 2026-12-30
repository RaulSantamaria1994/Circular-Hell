import { expect, it } from "vitest";
import { chooseAction } from "../src/ai/ai.ts";
import {
  countUnits,
  createGame,
  decider,
  type GameEvent,
  type GameState,
  remember,
  undo,
  viewFor,
} from "../src/engine/index.ts";
import { rematch } from "../src/ui/newMatch.ts";
import { act, army, finish, openGame, place, sectorAt } from "./helpers.ts";

/** Dominio de cada demonio según los tres orígenes. */
const sums = ({ story }: GameState) =>
  story?.origins.map((from) => from.public + from.secret + from.throne);
const dominions = ({ players }: GameState) => players.map((player) => player.dominion);

it("en partidas enteras los tres orígenes suman el Dominio, también al deshacer", () => {
  for (const seed of [1, 2]) {
    let state = createGame({ seed });
    let past: GameState[] = [];
    const battles = new Map<number, Extract<GameEvent, { type: "battle" }>>();
    while (state.winner === null) {
      const next = act(state, chooseAction(viewFor(state, decider(state))));
      past = remember(past, state, next);
      state = next;
      expect(sums(state)).toEqual(dominions(state));
      const back = past.at(-1);
      if (back) expect(sums(undo(state, back))).toEqual(dominions(back));
      for (const event of state.events) if (event.type === "battle") battles.set(event.id, event);
    }
    const dead = [...battles.values()]
      .filter((battle) => battle.defense.player !== null && battle.guards === 0)
      .map(({ attack, defense }) => countUnits(attack.losses) + countUnits(defense.losses));
    const fiercest = state.story?.battle?.event;
    expect(fiercest?.rounds).toEqual([]);
    expect(
      fiercest && countUnits(fiercest.attack.losses) + countUnits(fiercest.defense.losses),
    ).toBe(Math.max(...dead));
    expect(viewFor(state, 0).story).toEqual(state.story);
  }
}, 30_000);

it("una batalla contra un guardián no es la más dura", () => {
  const state = openGame();
  const from = sectorAt(state, 3, 0);
  place(from, 0, { imp: 6 });
  const to = sectorAt(state, 3, 1);
  Object.assign(to, { owner: null, guardian: 3, units: army({}) });
  const after = finish(
    act(state, { type: "march", from: from.id, to: to.id, units: army({ imp: 5 }) }),
  );
  expect(after.events.some((event) => event.type === "battle")).toBe(true);
  expect(after.story?.battle).toBeNull();
});

it("una partida empezada antes de contarse se puede seguir, sin historia", () => {
  const { story: _story, ...rest } = createGame({ seed: 4 });
  const next = act(rest, { type: "endTurn" });
  expect(next.story).toBeUndefined();
  expect(next.active).toBe(1);
});

it("la revancha es otra partida con las mismas personas y el mismo nivel", () => {
  const state = createGame({ seed: 9, factions: ["leviatan", "baal", "belcebu", "mammon"] });
  const match = { state, humans: [true, false, false, true], skill: "easy" as const, guide: [] };
  const next = rematch(match);
  const people = next.state.players.filter(({ id }) => next.humans[id]).map((p) => p.faction);
  expect(people.sort()).toEqual(["leviatan", "mammon"]);
  expect(next.skill).toBe("easy");
  expect(next.state.round).toBe(1);
  expect(next.state.rng).not.toBe(state.rng);
  expect(next).not.toHaveProperty("guide");
});
