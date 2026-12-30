import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { chooseAction } from "../src/ai/ai.ts";
import {
  type Action,
  actionCost,
  createGame,
  decider,
  type GameState,
  isWheelHeld,
  legalActions,
  missionProgress,
  nextHarvest,
  type PlayerId,
  pickerOf,
  RULES,
  remember,
  SIN_IDS,
  SINS,
  type SinId,
  viewFor,
} from "../src/engine/index.ts";
import { Sins } from "../src/ui/Sins.tsx";
import { eventText, SIN_TEXT } from "../src/ui/text.ts";
import { handoffTo } from "../src/ui/useMatch.ts";
import {
  act,
  army,
  choose,
  endTurn,
  lastEvent,
  openGame,
  place,
  reasonFor,
  sectorAt,
} from "./helpers.ts";

const pick = (sin: SinId): Action => ({ type: "pick", sin });
const borrow = (sin: SinId): Action => ({ type: "borrow", sin });

/** Turno del primer jugador: suyo es `mine`, y de los demás, en orden de turno, `others`. */
function turnWith(mine: SinId, others: [SinId, SinId, SinId] = ["pride", "greed", "lust"]) {
  const state = openGame();
  for (const sin of SIN_IDS) state.sins[sin].by = null;
  // Hay que llegar a la elección con la partida ya preparada.
  state.actionsLeft = 0;
  let next = state;
  for (const sin of [...others].reverse()) next = act(next, pick(sin));
  return act(next, pick(mine));
}

describe("elegir pecado", () => {
  it("la partida empieza eligiendo, antes de que nadie coseche ni pueda hacer otra cosa", () => {
    const state = createGame({ seed: 2 });
    expect(pickerOf(state)).toBe(3);
    expect(decider(state)).toBe(3);
    expect(state.events).toEqual([]);
    expect(reasonFor(state, { type: "endTurn" })).toMatch(/elegir pecado/);
    expect(legalActions(state)).toEqual(SIN_IDS.map(pick));
    const ready = choose(state);
    expect(pickerOf(ready)).toBeNull();
    expect(decider(ready)).toBe(0);
    expect(ready.actionsLeft).toBe(RULES.actionsPerTurn);
  });

  it("elige primero quien tiene menos Dominio y, si empatan, quien juega más tarde", () => {
    let state = createGame({ seed: 2 });
    [5, 2, 7, 2].forEach((dominion, id) => {
      state.players[id].dominion = dominion;
    });
    const order: (PlayerId | null)[] = [];
    while (pickerOf(state) !== null) {
      order.push(pickerOf(state));
      state = act(state, legalActions(state)[0]);
    }
    expect(order).toEqual([3, 1, 0, 2]);
  });

  it("cada pecado es de uno solo, y no se cambia", () => {
    const state = act(createGame({ seed: 2 }), pick("wrath"));
    expect(state.sins.wrath.by).toBe(3);
    expect(reasonFor(state, pick("wrath"))).toMatch(/dueño/);
    expect(remember([], createGame({ seed: 2 }), state)).toEqual([]);
    expect(reasonFor(choose(state), pick("lust"))).toMatch(/Ya tienes/);
  });

  it("los que nadie elige guardan almas, y se las queda quien los elija después", () => {
    let state = choose(createGame({ seed: 2 }));
    const free = SIN_IDS.filter((sin) => state.sins[sin].by === null);
    expect(free).toHaveLength(3);
    for (const sin of SIN_IDS)
      expect(state.sins[sin].souls).toBe(free.includes(sin) ? RULES.sinSouls : 0);
    for (let i = 0; i < 4; i++) state = act(state, { type: "endTurn" });
    expect(pickerOf(state)).not.toBeNull();
    const who = decider(state);
    const { souls } = state.players[who];
    const next = act(state, pick(free[0]));
    expect(next.players[who].souls).toBe(souls + RULES.sinSouls);
    expect(next.sins[free[0]].souls).toBe(0);
    expect(next.sins[free[1]].souls).toBe(RULES.sinSouls);
    expect(lastEvent(next, "pick")).toMatchObject({ player: who, souls: RULES.sinSouls });
  });

  it("todos ven qué ha elegido cada uno", () => {
    const state = turnWith("wrath");
    for (const id of [0, 1, 2, 3] as const) expect(viewFor(state, id).sins).toEqual(state.sins);
  });

  it("la IA elige siempre algo legal", () => {
    for (let seed = 1; seed < 12; seed++) {
      let state = createGame({ seed });
      while (pickerOf(state) !== null) {
        const action = chooseAction(viewFor(state, decider(state)), "easy");
        expect(action.type).toBe("pick");
        state = act(state, action);
      }
    }
  });
});

describe("entre una ronda y la siguiente", () => {
  /** El cuarto acaba su turno y toca elegir pecado. */
  const nextRound = (prepare: (state: GameState) => void) => {
    const state = openGame();
    state.active = 3;
    prepare(state);
    const next = act(state, { type: "endTurn" });
    expect(pickerOf(next)).not.toBeNull();
    return next;
  };

  it("lo que hizo el cuarto en su turno no cuenta para nadie", () => {
    const state = nextRound((before) => {
      before.missions[0] = "chaos";
      before.feats.cards = 2;
      Object.assign(before, { claims: 1, marched: true, passiveUsed: true, borrowed: true });
      expect(missionProgress(before, 3, "chaos")).toBe(2);
    });
    for (const id of [0, 1, 2, 3] as const) expect(missionProgress(state, id, "chaos")).toBe(0);
    expect(state).toMatchObject({
      claims: 0,
      marched: false,
      passiveUsed: false,
      borrowed: false,
      boons: [],
    });
  });

  it("la próxima cosecha que se anuncia es la que llega, sea de quien sea el Eclipse", () => {
    for (const player of [0, 1, 2, 3] as const)
      for (const owner of [0, 1, 2, 3] as const) {
        let state = nextRound((before) => {
          before.wheel = { ring: 1, spin: 1 };
          before.effects = [{ player, card: "eclipse", ring: 2 }];
          Object.assign(sectorAt(before, 2, 0), { owner, terrain: "souls", yield: 4 });
        });
        const { souls } = nextHarvest(viewFor(state, owner), owner);
        // Quien juega después del Eclipse ya lo encuentra acabado; quien juega antes, no.
        expect(souls, `de ${player} para ${owner}`).toBe(
          RULES.citadelSouls + (player <= owner ? 4 : 0),
        );
        state = choose(state);
        while (state.active !== owner) state = act(state, { type: "endTurn" });
        expect(lastEvent(state, "harvest")).toMatchObject({ player: owner, souls });
      }
  });

  it("el Ancla del primero acaba con la ronda: la rueda avisa de que girará", () => {
    for (const player of [0, 1, 2, 3] as const) {
      const state = nextRound((before) => {
        before.effects = [{ player, card: "anchor", ring: 2 }];
      });
      state.wheel = { ring: 2, spin: 1 };
      expect(isWheelHeld(state)).toBe(false);
    }
  });
});

describe("lo que hace cada pecado", () => {
  const home = (state: GameState) => sectorAt(state, 3, 0);
  /** Una acción de cada tipo que un pecado puede ahorrar. */
  const free: [SinId, (state: GameState) => Action][] = [
    ["envy", () => ({ type: "research", branch: "war" })],
    ["gluttony", (s) => ({ type: "recruit", sector: home(s).id, units: army({ imp: 1 }) })],
    [
      "wrath",
      (s) => ({
        type: "march",
        from: home(s).id,
        to: sectorAt(s, 3, 1).id,
        units: army({ imp: 1 }),
      }),
    ],
    ["sloth", (s) => ({ type: "build", sector: sectorAt(s, 2, 4).id, building: "bastion" })],
    ["sloth", (s) => ({ type: "improve", sector: sectorAt(s, 2, 5).id })],
  ];
  it.each(free)("%s ahorra la acción una vez", (sin, action) => {
    const state = turnWith(sin);
    place(sectorAt(state, 2, 4), 0, {});
    Object.assign(place(sectorAt(state, 2, 5), 0, {}), { building: "mine", level: 1 });
    expect(state.boons).toEqual([sin]);
    const next = act(state, action(state));
    expect(next.actionsLeft).toBe(state.actionsLeft);
    expect(next.boons).toEqual([]);
    state.actionsLeft = 0;
    expect(legalActions(state)).toContainEqual(expect.objectContaining(action(state)));
    state.boons = [];
    expect(reasonFor(state, action(state))).toMatch(/acciones/);
  });

  it("no se gasta en lo que ya es gratis por la tecnología", () => {
    const state = turnWith("wrath");
    state.players[0].tech.war = 3;
    const march = free[2][1](state);
    let next = act(state, march);
    expect([next.boons, next.actionsLeft]).toEqual([["wrath"], state.actionsLeft]);
    next = act(next, march);
    expect([next.boons, next.actionsLeft]).toEqual([[], state.actionsLeft]);
    expect(actionCost(next, march)).toBe(1);
  });

  it("Avaricia da azufre y Lujuria, cartas, al empezar el turno", () => {
    const plain = turnWith("wrath").players[0];
    expect(turnWith("greed", ["pride", "wrath", "lust"]).players[0].brimstone).toBe(
      plain.brimstone + (SINS.greed.brimstone ?? 0),
    );
    expect(turnWith("lust", ["pride", "wrath", "greed"]).players[0].hand).toHaveLength(
      SINS.lust.cards ?? 0,
    );
  });

  it("Soberbia deja cumplir una misión más", () => {
    for (const [sin, limit] of [
      ["wrath", 1],
      ["pride", 2],
    ] as const) {
      let state = turnWith(sin, ["envy", "greed", "lust"]);
      state.players[0].missions = ["soulTribute", "fireTribute"];
      state = act(state, { type: "claim", mission: "fireTribute" });
      const reason = reasonFor(state, { type: "claim", mission: "soulTribute" });
      if (limit === 2) expect(reason).toBeNull();
      else expect(reason).toMatch(/este turno/);
    }
  });

  it("lo que no se usa se pierde al acabar el turno", () => {
    const state = turnWith("wrath", ["envy", "greed", "lust"]);
    const next = act(state, { type: "endTurn" });
    expect(next.boons).toEqual(["envy"]);
    expect(endTurn(endTurn(endTurn(next))).boons).toEqual([]);
  });
});

describe("usar el pecado de un rival", () => {
  it("le paga a su dueño y hace el mismo efecto, sin quitárselo", () => {
    const state = turnWith("wrath");
    const next = act(state, borrow("greed"));
    expect(next.players[0].souls).toBe(state.players[0].souls - RULES.sinPrice);
    expect(next.players[2].souls).toBe(state.players[2].souls + RULES.sinPrice);
    expect(next.players[0].brimstone).toBe(
      state.players[0].brimstone + (SINS.greed.brimstone ?? 0),
    );
    expect(next.actionsLeft).toBe(state.actionsLeft);
    const his = act(act(next, { type: "endTurn" }), { type: "endTurn" });
    expect(lastEvent(his, "sin")).toMatchObject({ player: 2, sin: "greed", from: null });
  });

  it("una vez por turno, con almas y solo si es de otro", () => {
    const state = turnWith("wrath");
    expect(reasonFor(state, borrow("wrath"))).toMatch(/tuyo/);
    expect(reasonFor(state, borrow("sloth"))).toMatch(/Nadie/);
    expect(reasonFor(act(state, borrow("greed")), borrow("pride"))).toMatch(/este turno/);
    state.players[0].hand = Array(RULES.handLimit).fill("gear");
    expect(reasonFor(state, borrow("lust"))).toMatch(/mano/);
    state.players[0].souls = RULES.sinPrice - 1;
    expect(reasonFor(state, borrow("greed"))).toMatch(/almas/);
    const next = act(state, { type: "endTurn" });
    expect(reasonFor(next, borrow("wrath"))).toBeNull();
  });

  it("se puede deshacer, salvo que robe cartas", () => {
    const state = turnWith("wrath");
    expect(remember([], state, act(state, borrow("greed")))).toHaveLength(1);
    expect(remember([], state, act(state, borrow("lust")))).toEqual([]);
  });

  it("la IA lo usa cuando ya no le quedan acciones y le compensa", () => {
    const state = turnWith("greed", ["wrath", "envy", "lust"]);
    state.actionsLeft = 0;
    state.players[0].brimstone = 0;
    state.players[0].hand = Array(RULES.handLimit).fill("gear");
    place(sectorAt(state, 3, 0), 0, { colossus: 3 });
    expect(chooseAction(viewFor(state, 0))).toEqual(borrow("wrath"));
  });
});

describe("en pantalla", () => {
  it("elegir es público: con varias personas, el dispositivo cambia de manos después", () => {
    const people = [true, false, true, true];
    const state = createGame({ seed: 2 });
    for (const holder of [null, 0, 2] as const) expect(handoffTo(state, people, holder)).toBeNull();
    expect(handoffTo(choose(state), people, null)).toBe(0);
  });

  it("en tu turno se lee qué te falta por aprovechar y qué puedes usar, de quién y por cuánto", () => {
    const state = turnWith("wrath");
    const html = (of: GameState) =>
      renderToStaticMarkup(createElement(Sins, { view: viewFor(of, 0), onAction: () => {} }));
    const before = html(state);
    expect(before).toContain("Ira: marchas una vez sin gastar acción.");
    for (const text of ["Soberbia, de Mammón", "Avaricia, de Belcebú", "Lujuria, de Leviatán"])
      expect(before).toContain(text);
    expect(before).toContain(`por ${RULES.sinPrice} almas`);
    expect(html(act(state, borrow("pride")))).not.toContain("de Mammón");
  });

  it("la crónica dice quién elige qué, y a quién se paga", () => {
    const state = turnWith("wrath");
    const next = act(state, borrow("greed"));
    expect(eventText(next, lastEvent(next, "sin"))).toBe(
      "Baal usa Avaricia y paga 2 almas a Belcebú.",
    );
    expect(eventText(state, lastEvent(state, "pick"))).toBe("Baal elige Ira y gana 1 alma.");
    for (const sin of SIN_IDS) expect(SIN_TEXT[sin].effect.length).toBeLessThan(60);
  });
});
