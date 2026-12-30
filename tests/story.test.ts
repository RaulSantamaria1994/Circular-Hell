import { expect, it } from "vitest";
import { chooseAction } from "../src/ai/ai.ts";
import {
  countUnits,
  createGame,
  decider,
  type GameEvent,
  type GameState,
  remember,
  type Story,
  undo,
  viewFor,
} from "../src/engine/index.ts";
import { record } from "../src/engine/story.ts";
import { rematch } from "../src/ui/newMatch.ts";
import {
  act,
  army,
  endTurn,
  finish,
  lastEvent,
  openGame,
  place,
  sectorAt,
  startGame,
  withDice,
} from "./helpers.ts";

/** Dominio de cada demonio según los tres orígenes. */
const sums = ({ story }: GameState) =>
  story?.origins.map((from) => from.public + from.secret + from.throne);
type BattleEvent = Extract<GameEvent, { type: "battle" }>;
const deaths = ({ attack, defense, guards }: BattleEvent) =>
  countUnits(attack.losses) + (guards > 0 ? 0 : countUnits(defense.losses));
const dominions = ({ players }: GameState) => players.map((player) => player.dominion);

it("en partidas enteras los tres orígenes suman el Dominio, también al deshacer", () => {
  for (const seed of [1, 2]) {
    let state = createGame({ seed });
    let past: GameState[] = [];
    const battles = new Map<number, BattleEvent>();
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
      .filter((battle) => battle.defense.player !== null)
      .map(deaths);
    const fiercest = state.story?.battle?.event;
    expect(fiercest?.rounds).toEqual([]);
    expect(fiercest && deaths(fiercest)).toBe(Math.max(...dead));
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

it("el ataque a un Bastión sin tropas cuenta con las bajas de quien ataca", () => {
  const state = openGame();
  const from = sectorAt(state, 3, 0);
  place(from, 0, { imp: 6 });
  const to = sectorAt(state, 3, 1);
  Object.assign(place(to, 1, {}), { building: "bastion", level: 2 });
  const march = { type: "march", from: from.id, to: to.id, units: army({ imp: 5 }) } as const;
  const after = withDice(
    state,
    march,
    ({ attack, defense }) => countUnits(attack.losses) > 0 && countUnits(defense.losses) > 1,
  );
  const event = after.story?.battle?.event;
  expect(event?.guards).toBeGreaterThan(0);
  expect(event?.id).toBe(lastEvent(after, "battle").id);
  // Los dados del Bastión no son tropas: basta una batalla con un muerto más para superarla.
  const story = structuredClone(after.story) as Story;
  const died = countUnits(lastEvent(after, "battle").attack.losses);
  const worse: BattleEvent = {
    ...lastEvent(after, "battle"),
    id: 999,
    guards: 0,
    attack: { player: 0, units: army({ imp: 9 }), losses: army({ imp: died + 1 }) },
    defense: { player: 1, units: army({ imp: 1 }), losses: army({}) },
  };
  record(story, 2, worse);
  expect(story.battle?.event.id).toBe(999);
});

it("una partida empezada antes de contarse se puede seguir, sin historia", () => {
  const { story: _story, ...rest } = startGame({ seed: 4 });
  const next = endTurn(rest);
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
