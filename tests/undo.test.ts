import { expect, it } from "vitest";
import { chooseAction } from "../src/ai/ai.ts";
import {
  applyAction,
  createGame,
  decider,
  type GameState,
  remember,
  undo,
  viewFor,
} from "../src/engine/index.ts";

const without = ({ events: _, nextEvent: __, ...state }: GameState) => state;
/** Lo que alguien puede llegar a saber: manos, misiones, sectores y dados. */
const known = (state: GameState) => [
  ...state.players.flatMap((p) => [...p.hand, ...p.missions].map((id) => `${p.id} ${id}`)),
  ...state.missions,
  ...state.sectors.filter((s) => s.revealed).map((s) => `sector ${s.id}`),
];

it("en partidas enteras se vuelve atrás sin perder nada y sin haber averiguado nada", () => {
  const undone = new Set<string>();
  const kept = new Set<string>();
  for (const seed of [1, 2, 3]) {
    let state = createGame({ seed });
    let past: GameState[] = [];
    while (state.winner === null) {
      const action = chooseAction(viewFor(state, decider(state)));
      const result = applyAction(state, action);
      if (!result.ok) throw new Error(result.reason);
      const next = remember(past, state, result.state);
      const name = action.type === "card" ? action.card : action.type;
      if (next.length > 0) {
        undone.add(name);
        expect(next).toHaveLength(past.length + 1);
        const back = undo(result.state, next.at(-1) as GameState);
        expect(without(back)).toEqual(without(state));
        expect(back.events.at(-1)).toMatchObject({ type: "undo", player: state.active });
        expect(back.nextEvent).toBe(result.state.nextEvent + 1);
        expect(result.state.active).toBe(state.active);
        const before = known(state);
        expect(known(result.state).filter((fact) => !before.includes(fact))).toEqual([]);
      } else kept.add(name);
      past = next;
      state = result.state;
    }
  }
  for (const name of ["march", "recruit", "build", "research", "burn", "claim"])
    expect(undone).toContain(name);
  for (const name of ["endTurn", "battleCard", "offering", "swap"]) {
    expect(kept).toContain(name);
    expect(undone).not.toContain(name);
  }
  // Marchar a lo desconocido y cumplir una misión pública descubren algo.
  expect(kept).toContain("march");
  expect(kept).toContain("claim");
}, 30_000);

it("deshacer no cambia el estado que recibe ni el recordado", () => {
  const start = createGame({ seed: 4 });
  const [card] = start.players[0].hand;
  if (!card) throw new Error("Falta una carta.");
  const burnt = applyAction(start, { type: "burn", card, gain: "souls" });
  if (!burnt.ok) throw new Error(burnt.reason);
  const [to] = remember([], start, burnt.state);
  const copies = structuredClone([burnt.state, to]);
  undo(burnt.state, to).players[0].hand.pop();
  expect([burnt.state, to]).toEqual(copies);
});
