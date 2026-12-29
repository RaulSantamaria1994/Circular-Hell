import { describe, expect, it } from "vitest";
import {
  areAdjacent,
  BUILDINGS,
  CARD_IDS,
  CARDS,
  type CardId,
  type CardTarget,
  cardPrice,
  countUnits,
  EFFECTS,
  type Effect,
  type GameState,
  harvestOf,
  isWheelHeld,
  legalActions,
  type MissionId,
  nextHarvest,
  type PlayerId,
  RULES,
  type Sector,
  type Units,
  viewFor,
} from "../src/engine/index.ts";
import { cardPriceText } from "../src/ui/text.ts";
import { act, army, lastEvent, openGame, place, reasonFor, sectorAt } from "./helpers.ts";

const BUY = { type: "buy" } as const;
const pass = (state: GameState, turns = 1): GameState =>
  turns === 0 ? state : pass(act(state, { type: "endTurn" }), turns - 1);

/** Juega una carta con el tablero abierto. */
const playCard = (
  card: CardId,
  target: CardTarget,
  prepare: (state: GameState) => void = () => {},
) => {
  const state = openGame();
  state.players[0].hand = [card];
  prepare(state);
  return act(state, { type: "card", card, target });
};
const middle = (state: GameState) => sectorAt(state, 2, 0);
const middleId = middle(openGame()).id;
const own = (change: Partial<Sector>) => (state: GameState) =>
  void Object.assign(middle(state), { owner: 0, ...change });
/** Por qué quien tiene el turno no puede jugar una carta que tiene en la mano. */
const problem = (state: GameState, card: CardId, target: CardTarget) => {
  state.players[state.active].hand = [card];
  return reasonFor(state, { type: "card", card, target });
};

describe("comprar cartas", () => {
  it("cuesta almas y azufre, no gasta acción y da la primera del mazo sin decir cuál", () => {
    const state = openGame();
    state.deck = ["gear", "quake"];
    const next = act(state, BUY);
    expect(next.players[0].hand).toHaveLength(1);
    const { souls, brimstone } = next.players[0];
    expect({ souls, brimstone }).toEqual({
      souls: 20 - RULES.cardCost.souls,
      brimstone: 20 - RULES.cardCost.brimstone,
    });
    expect(next.actionsLeft).toBe(RULES.actionsPerTurn);
    expect(lastEvent(next, "buy")).toEqual({ type: "buy", id: expect.any(Number), player: 0 });
    expect(viewFor(next, 1).players[0].hand).toEqual([null]);
  });

  it("también se puede sin acciones, y jugarlas no cuesta almas ni azufre", () => {
    const state = openGame();
    state.actionsLeft = 0;
    expect(reasonFor(state, BUY)).toBeNull();
    const { souls, brimstone } = playCard("gear", { ring: 1, steps: 1 }).players[0];
    expect([souls, brimstone]).toEqual([20, 20]);
  });

  it("Mammón paga menos", () => {
    const state = openGame();
    state.active = 1;
    const { souls, brimstone } = act(state, BUY).players[1];
    const price = cardPrice("mammon");
    expect({ souls, brimstone }).toEqual({
      souls: 20 - price.souls,
      brimstone: 20 - price.brimstone,
    });
    expect(price.souls + price.brimstone).toBe(1);
    expect([cardPriceText("baal"), cardPriceText("mammon")]).toEqual([
      "1 alma y 1 azufre",
      "1 alma",
    ]);
  });

  it("no se puede sin almas, sin azufre ni con la mano llena", () => {
    const state = openGame();
    const price = cardPrice("baal");
    Object.assign(state.players[0], { ...price, brimstone: price.brimstone - 1 });
    expect(reasonFor(state, BUY)).toMatch(/azufre/);
    Object.assign(state.players[0], { ...price, souls: price.souls - 1 });
    expect(reasonFor(state, BUY)).toMatch(/almas/);
    Object.assign(state.players[0], price);
    state.players[0].hand = Array(RULES.handLimit).fill("gear");
    expect(reasonFor(state, BUY)).toMatch(/caben/);
  });

  it("al agotarse el mazo se barajan los descartes", () => {
    let state = openGame();
    Object.assign(state, { deck: [], discard: ["gear", "quake"] });
    state = act(act(state, BUY), BUY);
    expect(state.players[0].hand).toHaveLength(2);
    expect(state.discard).toEqual([]);
  });

  it("la cosecha no da cartas, salvo con Ruinas", () => {
    expect(harvestOf(openGame(), 0).cards).toBe(0);
    const state = openGame();
    own({ terrain: "ruins", yield: 1 })(state);
    expect(pass(state, 4).players[0].hand).toHaveLength(1);
  });
});

describe("las cartas", () => {
  it("hay más de las que caben en todas las manos: siempre queda alguna que comprar", () => {
    const copies = CARD_IDS.reduce((sum, id) => sum + CARDS[id].copies, 0);
    expect(copies).toBeGreaterThan(4 * RULES.handLimit);
  });

  it("todas tienen a qué apuntar en un tablero corriente, y ninguna da Dominio", () => {
    for (const card of CARD_IDS) {
      const state = openGame();
      state.players[0].hand = [card];
      Object.assign(middle(state), { owner: 0, terrain: "souls", yield: 2 });
      Object.assign(sectorAt(state, 2, 3), { owner: 1, building: "mine", level: 1 });
      const options = legalActions(state).filter((a) => a.type === "card");
      expect(options.length, card).toBeGreaterThan(0);
      for (const action of options)
        expect(act(state, action).players.map((p) => p.dominion)).toEqual([0, 0, 0, 0]);
    }
  });

  it("Rueda trucada cambia el giro anunciado sin girar todavía, y roba", () => {
    const after = playCard("clock", { ring: 3, steps: -1 });
    expect(after.wheel).toEqual({ ring: 3, spin: -1 });
    expect(after.rotation).toEqual([0, 0, 0, 0]);
    expect(after.players[0].hand).toHaveLength(EFFECTS.clockCards);
    expect(pass(after, 4).rotation).toEqual([0, 0, 0, -1]);
  });

  it("Torbellino gira los tres anillos hacia donde se elige", () => {
    expect(playCard("maelstrom", { steps: 1 }).rotation).toEqual([0, 1, -1, 1]);
    expect(playCard("maelstrom", { steps: -1 }).rotation).toEqual([0, -1, 1, -1]);
    for (const target of [{}, { steps: 2 }])
      expect(problem(openGame(), "maelstrom", target)).toMatch(/hacia dónde/);
  });

  it("Inercia gira un anillo y devuelve la acción", () => {
    const after = playCard("surge", { ring: 2, steps: -1 });
    expect(after.rotation).toEqual([0, 0, -1, 0]);
    expect(after.actionsLeft).toBe(RULES.actionsPerTurn - 1 + EFFECTS.surgeActions);
  });

  it("Erupción aumenta lo que da un pozo o un filón propio", () => {
    const after = playCard("eruption", { sector: middleId }, own({ terrain: "souls", yield: 2 }));
    expect(after.sectors[middleId].yield).toBe(3);
  });

  it("Profanación crea ruinas donde ya cabe un Altar", () => {
    let after = playCard("defile", { sector: middleId }, (state) => {
      own({ terrain: "souls", yield: 3 })(state);
      state.players[0].tech.abyss = 1;
    });
    expect(after.sectors[middleId]).toMatchObject({ terrain: "ruins", yield: 1 });
    after = act(after, { type: "build", sector: middleId, building: "altar" });
    expect(after.sectors[middleId].building).toBe("altar");
  });

  it("Despertar quita el dueño y pone un guardián, pero no sobre tropas ni edificios", () => {
    const target = { sector: middleId };
    const after = playCard("awaken", target, own({ owner: 1 }));
    expect(after.sectors[middleId]).toMatchObject({
      owner: null,
      guardian: RULES.awakenedGuardian,
    });
    const guarded = openGame();
    place(middle(guarded), 1, { imp: 1 });
    expect(problem(guarded, "awaken", target)).toBeTruthy();
    place(middle(guarded), 1, {}).building = "mine";
    expect(problem(guarded, "awaken", target)).toBeTruthy();
  });

  it("Seísmo quita niveles y Falla intercambia dos sectores", () => {
    let state = openGame();
    const [a, b] = [sectorAt(state, 2, 1), sectorAt(state, 2, 5)];
    Object.assign(a, { building: "bastion", level: 2 });
    state.players[0].hand = ["quake", "quake", "fault"];
    const quake = { type: "card", card: "quake", target: { sector: a.id } } as const;
    state = act(state, quake);
    expect(state.sectors[a.id]).toMatchObject({ building: "bastion", level: 1 });
    state = act(state, quake);
    expect(state.sectors[a.id]).toMatchObject({ building: null, level: 0 });
    state = act(state, { type: "card", card: "fault", target: { sector: a.id, sector2: b.id } });
    expect([state.sectors[a.id].index, state.sectors[b.id].index]).toEqual([5, 1]);
  });

  it("Grieta traslada un ejército entero por su anillo", () => {
    const state = openGame();
    const [home, far] = [sectorAt(state, 3, 0), sectorAt(state, 3, 3)];
    const { units } = home;
    const after = playCard("rift", { sector: home.id, sector2: far.id });
    expect(after.sectors[far.id]).toMatchObject({ owner: 0, units });
    expect(countUnits(after.sectors[home.id].units)).toBe(0);
  });

  it("Edicto cambia una misión pública, y no una secreta", () => {
    const state = openGame();
    const [first, second, third] = state.missions;
    const after = playCard("edict", { mission: second });
    expect(after.missions.slice(0, 2)).toEqual([first, third]);
    expect(after.missions).toHaveLength(RULES.publicMissions);
    expect(after.missions).not.toContain(second);
    expect(after.missionDiscard).toContain(second);
    expect(lastEvent(after, "edict")).toMatchObject({ player: 0, mission: second });
    const secret = state.players[0].missions[0] as MissionId;
    expect(problem(openGame(), "edict", { mission: secret })).toMatch(/pública/);
  });

  it("Permuta cambia de anillo dos sectores con todo lo que tienen", () => {
    const outer = sectorAt(openGame(), 3, 3).id;
    const change = (state: GameState) => {
      Object.assign(place(middle(state), 1, { imp: 2 }), { building: "mine", level: 1 });
    };
    const after = playCard("exchange", { sector: outer, sector2: middleId }, change);
    expect(after.sectors[middleId]).toMatchObject({
      ring: 3,
      index: 3,
      owner: 1,
      units: { imp: 2 },
      building: "mine",
    });
    expect(after.sectors[outer]).toMatchObject({ ring: 2, index: 0 });
    expect(areAdjacent(after, after.sectors[middleId], sectorAt(after, 3, 4))).toBe(true);
  });

  it("Permuta no vale con ciudadelas, sectores ocultos ni otros anillos", () => {
    const state = openGame();
    const at = (ring: number, index: number) => sectorAt(state, ring, index);
    const swap = (a: Sector, b: Sector) =>
      problem(state, "exchange", { sector: a.id, sector2: b.id });
    expect(swap(at(2, 0), at(3, 0))).toMatch(/ciudadelas/);
    expect(swap(at(2, 0), at(2, 1))).toMatch(/medio/);
    expect(swap(at(1, 0), at(2, 0))).toMatch(/medio/);
    expect(swap(at(2, 0), at(3, 3))).toBeNull();
    at(3, 3).revealed = false;
    expect(swap(at(2, 0), at(3, 3))).toMatch(/descubiertos/);
  });
});

describe("las cartas que duran", () => {
  const LASTING: [CardId, (state: GameState) => CardTarget][] = [
    ["chain", (s) => ({ sector: middle(s).id, sector2: sectorAt(s, 2, 1).id })],
    ["bridge", (s) => ({ sector: middle(s).id, sector2: sectorAt(s, 2, 4).id })],
    ["anchor", () => ({ ring: 2 })],
    ["eclipse", () => ({ ring: 2 })],
    ["truce", (s) => ({ sector: middle(s).id })],
  ];
  it.each(LASTING)("%s acaba al empezar el siguiente turno de quien la jugó", (card, target) => {
    const after = playCard(card, target(openGame()));
    expect(after.effects).toMatchObject([{ player: 0, card }]);
    expect(viewFor(after, 2).effects).toEqual(after.effects);
    expect(pass(after, 3).effects).toHaveLength(1);
    expect(pass(after, 4).effects).toEqual([]);
  });

  /** Si las tropas del jugador 0 llegan del sector medio de enfrente a otro. */
  const reaches = (state: GameState, to: Sector) => {
    const from = place(middle(state), 0, { imp: 1 });
    const units: Units = army({ imp: 1 });
    return reasonFor(state, { type: "march", from: from.id, to: to.id, units }) === null;
  };

  it("Cadena separa a dos vecinos, y Puente une a dos que no lo son", () => {
    const base = openGame();
    const [near, far] = [sectorAt(base, 2, 1), sectorAt(base, 2, 4)];
    expect([reaches(base, near), reaches(base, far)]).toEqual([true, false]);
    const chained = playCard("chain", { sector: near.id, sector2: middleId });
    expect(reaches(chained, near)).toBe(false);
    expect(areAdjacent(chained, near, sectorAt(chained, 2, 2))).toBe(true);
    const bridged = playCard("bridge", { sector: middleId, sector2: far.id });
    expect(reaches(bridged, far)).toBe(true);
    expect(problem(openGame(), "chain", { sector: middleId, sector2: far.id })).toMatch(/vecinos/);
    expect(problem(openGame(), "bridge", { sector: middleId, sector2: near.id })).toMatch(
      /ya son vecinos/,
    );
  });

  it("entre dos sectores con Puente y Cadena manda la Cadena", () => {
    const bridged = playCard("bridge", {
      sector: middleId,
      sector2: sectorAt(openGame(), 2, 4).id,
    });
    const target = { sector: middleId, sector2: sectorAt(bridged, 2, 4).id };
    bridged.players[0].hand = ["chain"];
    const both = act(bridged, { type: "card", card: "chain", target });
    expect(areAdjacent(both, middle(both), sectorAt(both, 2, 4))).toBe(false);
  });

  it("Ancla frena la rueda, las cartas y a Leviatán, pero no a Rueda trucada", () => {
    const after = playCard("anchor", { ring: 2 }, (state) => {
      state.wheel = { ring: 2, spin: 1 };
    });
    expect(problem(after, "gear", { ring: 2, steps: 1 })).toMatch(/anclado/);
    expect(problem(after, "gear", { ring: 1, steps: 1 })).toBeNull();
    expect(problem(after, "clock", { ring: 2, steps: 1 })).toBeNull();
    after.players[0].hand = ["maelstrom"];
    const spun = act(after, { type: "card", card: "maelstrom", target: { steps: 1 } });
    expect(spun.rotation).toEqual([0, 1, 0, 1]);
    const leviatan = pass(after, 3);
    expect(reasonFor(leviatan, { type: "twist", ring: 2, spin: 1 })).toMatch(/anclado/);
    const round = pass(leviatan);
    expect(round.rotation).toEqual([0, 0, 0, 0]);
    expect(lastEvent(round, "held")).toMatchObject({ ring: 2 });
    // La rueda anuncia el giro siguiente aunque este no se haya hecho.
    expect(round.wheelBag).toHaveLength(leviatan.wheelBag.length - 1);
  });

  it("se sabe si la rueda encontrará el Ancla o si habrá acabado antes", () => {
    const state = openGame();
    state.wheel = { ring: 2, spin: 1 };
    const held = (player: PlayerId, active: PlayerId) =>
      isWheelHeld({ ...state, active, effects: [{ player, card: "anchor", ring: 2 }] });
    // Las de quien ya ha jugado en esta ronda duran; las de quien aún no, acaban en su turno.
    expect([held(1, 1), held(0, 2)]).toEqual([true, true]);
    expect([held(3, 1), held(2, 0)]).toEqual([false, false]);
  });

  it("Eclipse deja sin almas los pozos del anillo, no el resto", () => {
    const wells = (state: GameState) => {
      Object.assign(sectorAt(state, 2, 2), { owner: 1, terrain: "souls", yield: 3 });
      Object.assign(sectorAt(state, 3, 3), { owner: 1, terrain: "souls", yield: 2 });
      Object.assign(sectorAt(state, 2, 3), { owner: 1, terrain: "brimstone", yield: 2 });
    };
    const before = openGame();
    wells(before);
    const usual = harvestOf(before, 1);
    const after = playCard("eclipse", { ring: 2 }, wells);
    expect(nextHarvest(after, 1)).toEqual({ ...usual, souls: usual.souls - 3 });
    expect(pass(after).players[1].souls).toBe(after.players[1].souls + usual.souls - 3);
  });

  it("la próxima cosecha no cuenta los Eclipses que habrán acabado", () => {
    const state = openGame();
    Object.assign(middle(state), { owner: 2, terrain: "souls", yield: 3 });
    // Jugado por el segundo: acaba en su turno, antes de que vuelva a cosechar el tercero.
    Object.assign(state, { active: 2, effects: [{ player: 1, card: "eclipse", ring: 2 }] });
    expect(harvestOf(state, 2).souls).toBe(RULES.citadelSouls);
    expect(nextHarvest(state, 2).souls).toBe(RULES.citadelSouls + 3);
    expect(pass(state, 4).players[2].souls).toBe(20 + RULES.citadelSouls + 3);
  });

  it("con el Eclipse de un rival la Mina no da almas al construirla; con el propio, sí", () => {
    const souls = (player: PlayerId, terrain: "souls" | "brimstone" = "souls") => {
      const state = openGame();
      own({ terrain, yield: 1 })(state);
      state.effects = [{ player, card: "eclipse", ring: 2 }];
      const built = act(state, { type: "build", sector: middleId, building: "mine" });
      const { souls, brimstone } = act(built, { type: "improve", sector: middleId }).players[0];
      return terrain === "souls" ? souls : brimstone + 2 * BUILDINGS.mine.cost;
    };
    expect(souls(1)).toBe(20);
    expect(souls(0)).toBe(20 + 2 * RULES.mineYield);
    expect(souls(1, "brimstone")).toBe(20 + 2 * RULES.mineYield);
  });

  it.each(LASTING)(
    "%s no se repite en el mismo sitio, salvo la de otro demonio",
    (card, target) => {
      const after = playCard(card, target(openGame()));
      // Con la Cadena, dos vecinos se pueden volver a unir: lo que se mira es el Puente propio.
      if (card === "bridge") after.effects.push({ ...after.effects[0], card: "chain" } as Effect);
      if (card === "chain") after.effects.push({ ...after.effects[0], card: "bridge" } as Effect);
      expect(problem(after, card, target(after))).toMatch(/ya hace efecto/);
      const rival = pass(after);
      if (card === "anchor" || card === "eclipse" || card === "truce")
        expect(problem(rival, card, target(rival))).toBeNull();
      if (card === "anchor" || card === "eclipse")
        expect(problem(after, card, { ring: 3 })).toBeNull();
    },
  );

  it("con Tregua solo entra el dueño del sector", () => {
    const target = { sector: middleId };
    const guard = (state: GameState) => void place(middle(state), 1, { imp: 1 });
    const after = playCard("truce", target, guard);
    const enter = (state: GameState, from: Sector) =>
      reasonFor(state, {
        type: "march",
        from: from.id,
        to: middleId,
        units: army({ imp: 1 }),
      });
    expect(enter(after, sectorAt(after, 3, 0))).toMatch(/Tregua/);
    const rider = place(sectorAt(after, 2, 4), 0, { imp: 1 });
    expect(problem(after, "rift", { sector: rider.id, sector2: middleId })).toMatch(/Tregua/);
    const rival = pass(after);
    expect(enter(rival, place(sectorAt(rival, 2, 1), 1, { imp: 1 }))).toBeNull();
    expect(problem(openGame(), "truce", { sector: sectorAt(openGame(), 3, 2).id })).toBeTruthy();
  });
});
