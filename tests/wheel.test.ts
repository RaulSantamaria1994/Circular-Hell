import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { chooseAction } from "../src/ai/ai.ts";
import {
  type Action,
  createGame,
  type GameState,
  isWheelHeld,
  leadingSpin,
  legalActions,
  remember,
  soulsOn,
  undo,
  viewFor,
  WHEEL_FACES,
  type WheelFace,
} from "../src/engine/index.ts";
import { previewOf } from "../src/ui/plan.ts";
import { eventText } from "../src/ui/text.ts";
import { BidPanel, WheelDialog } from "../src/ui/Wheel.tsx";
import { act, endTurn, lastEvent, openGame, place, reasonFor, sectorAt } from "./helpers.ts";

const middle: WheelFace = { ring: 2, spin: 1 };
const outer: WheelFace = { ring: 3, spin: -1 };
const inner: WheelFace = { ring: 1, spin: 1 };
const bid = (face: WheelFace, souls = 1): Action => ({ type: "bid", ...face, souls });

/** La rueda anuncia el anillo medio a derechas. */
function table() {
  const state = openGame();
  state.wheel = { ...middle };
  return state;
}

/** Cada jugador, en orden de turno, pone lo suyo y acaba el turno. */
function round(state: GameState, bids: (Action | null)[]): GameState {
  let next = state;
  for (const each of bids) next = endTurn(each ? act(next, each) : next);
  return next;
}

describe("pujar por la rueda", () => {
  it("cuesta las almas puestas y ninguna acción, y se puede repetir", () => {
    const state = table();
    const next = act(act(state, bid(outer, 2)), bid(outer));
    expect(next.players[0].souls).toBe(state.players[0].souls - 3);
    expect(next.actionsLeft).toBe(state.actionsLeft);
    expect(soulsOn(next, outer)).toBe(3);
    expect(leadingSpin(next)).toEqual(outer);
  });

  it("gira lo que más almas suma entre todos, y la ronda siguiente empieza sin almas", () => {
    // Dos de 2 juntos pueden más que uno de 3.
    const next = round(table(), [bid(inner, 3), bid(outer, 2), bid(outer, 2), null]);
    expect(next.rotation).toEqual([0, 0, 0, -1]);
    expect(lastEvent(next, "rotate")).toMatchObject({ ring: 3, player: null, cause: "wheel" });
    expect(next.bids).toEqual([]);
    expect(leadingSpin(next)).toEqual(next.wheel);
  });

  it("sin almas o con empate gira lo anunciado, aunque no esté entre los empatados", () => {
    expect(round(table(), [null, null, null, null]).rotation).toEqual([0, 0, 1, 0]);
    const tied = round(table(), [bid(inner, 2), bid(outer, 2), bid(middle), null]);
    expect(tied.rotation).toEqual([0, 0, 1, 0]);
  });

  it("también se puja por lo anunciado, para que no lo cambien", () => {
    const next = round(table(), [bid(middle, 2), bid(outer, 2), null, null]);
    expect(next.rotation).toEqual([0, 0, 1, 0]);
  });

  it("las almas se pierden, gane o no el giro", () => {
    const state = table();
    const total = ({ players }: GameState) => players.reduce((sum, p) => sum + p.souls, 0);
    const paid = act(act(state, bid(inner)), bid(outer, 2));
    expect(total(paid)).toBe(total(state) - 3);
    // Mismas cosechas con y sin pujas: la diferencia sigue siendo lo puesto.
    expect(total(endTurn(paid))).toBe(total(endTurn(state)) - 3);
  });

  it("si gana un anillo anclado, no gira ninguno", () => {
    const state = table();
    state.effects = [{ player: 1, card: "anchor", ring: 3 }];
    state.active = 3;
    expect(isWheelHeld(state)).toBe(false);
    const paid = act(state, bid(outer));
    expect(isWheelHeld(paid)).toBe(true);
    const next = act(paid, { type: "endTurn" });
    expect(next.rotation).toEqual([0, 0, 0, 0]);
    expect(lastEvent(next, "held")).toMatchObject({ ring: 3 });
  });

  it("Rueda trucada cambia lo anunciado, no las almas puestas", () => {
    const state = table();
    state.players[0].hand = ["clock"];
    const card = { type: "card", card: "clock", target: { ring: 1, steps: 1 } } as const;
    expect(leadingSpin(act(state, card))).toEqual(inner);
    expect(leadingSpin(act(act(state, bid(outer)), card))).toEqual(outer);
  });

  it("no se ponen más almas de las que hay, ni cero, ni en un giro que no existe", () => {
    const state = table();
    state.players[0].souls = 2;
    expect(reasonFor(state, bid(outer, 3))).toMatch(/almas/);
    for (const souls of [0, -1, 1.5])
      expect(reasonFor(state, bid(outer, souls))).toMatch(/cuántas/);
    expect(reasonFor(state, bid({ ring: 4, spin: 1 } as never))).toMatch(/giro/);
    expect(legalActions(state).filter(({ type }) => type === "bid")).toHaveLength(12);
    expect(reasonFor(createGame({ seed: 2 }), bid(outer))).toMatch(/elegir pecado/);
  });

  it("se deshace, y las almas vuelven", () => {
    const state = table();
    const next = act(state, bid(outer, 2));
    const [past] = remember([], state, next);
    const back = undo(next, past);
    expect([back.players[0].souls, back.bids]).toEqual([state.players[0].souls, []]);
  });
});

describe("la IA y la rueda", () => {
  const safe: WheelFace = { ring: 1, spin: -1 };

  /** Baal, sin acciones, pierde un buen edificio si el ejército de al lado no se aleja con su anillo. */
  function threatened(souls: number) {
    const state = table();
    state.bids = [{ player: 2, ...outer, souls: 2 }];
    place(sectorAt(state, 1, 0), 1, { colossus: 4 });
    const jewel = { owner: 0, terrain: "bones", yield: 2, building: "pandemonium", level: 2 };
    Object.assign(sectorAt(state, 2, 1), jewel);
    Object.assign(state, { actionsLeft: 0, borrowed: true });
    Object.assign(state.players[0], { souls, brimstone: 0, missions: [] });
    state.missions = [];
    return state;
  }

  it("pone las almas justas para que gane el giro que le conviene, y no más", () => {
    const state = threatened(9);
    const action = chooseAction(viewFor(state, 0));
    expect(action).toEqual(bid(safe, 3));
    const next = act(state, action);
    expect(leadingSpin(next)).toEqual(safe);
    expect(chooseAction(viewFor(next, 0))).toEqual({ type: "endTurn" });
  });

  it("si no le alcanzan para ganar, no pone ninguna", () => {
    expect(chooseAction(viewFor(threatened(2), 0))).toEqual({ type: "endTurn" });
  });
});

describe("lo que se lee de la rueda", () => {
  const dialog = (state: GameState, onPick?: () => void) =>
    renderToStaticMarkup(
      createElement(WheelDialog, { view: viewFor(state, 0), onPick, onClose: () => {} }),
    );
  const panel = (state: GameState, face: WheelFace) =>
    renderToStaticMarkup(
      createElement(BidPanel, {
        view: viewFor(state, 0),
        face,
        onChange: () => {},
        onBid: () => {},
        onClose: () => {},
      }),
    ).replace(/<[^>]+>/g, "");

  it("dice qué va ganando, qué se anunció y quién ha puesto cuánto", () => {
    const text = dialog(act(act(table(), bid(outer, 2)), bid(outer)), () => {});
    expect(text).toContain("Anillo exterior, a izquierdas</b><small>Va ganando. Baal: 3.</small>");
    expect(text).toContain("Anillo medio, a derechas</b><small>Lo anuncia la rueda.</small>");
    expect(dialog(table())).toContain("Va ganando. Lo anuncia la rueda.");
  });

  it("fuera de tu turno no se puede pujar, y lo dice", () => {
    expect(dialog(table())).toContain("Se puja en tu turno.");
    expect(dialog(table()).match(/disabled/g)).toHaveLength(WHEEL_FACES.length);
    expect(dialog(table(), () => {})).not.toContain("disabled");
  });

  it("al pujar se lee cómo va ese giro y contra cuál", () => {
    const state = act(table(), bid(outer, 2));
    expect(panel(state, outer)).toContain("Este giro tiene 2 almas. Va ganando. Baal: 2.");
    expect(panel(state, inner)).toContain(
      "Este giro tiene 0 almas. Va ganando el anillo exterior, a izquierdas, con 2 almas.",
    );
    state.players[0].souls = 0;
    expect(panel(state, inner)).toContain("Te faltan almas.");
  });

  it("el tablero enseña el giro por el que se puja", () => {
    const view = viewFor(table(), 0);
    expect([...previewOf(view, { type: "bid", face: outer })]).toEqual([[3, -1]]);
  });

  it("la crónica cuenta quién pone almas y dónde", () => {
    const state = act(table(), bid(outer, 2));
    expect(eventText(state, lastEvent(state, "bid"))).toBe(
      "Baal pone 2 almas para que gire el anillo exterior, a izquierdas.",
    );
  });
});
