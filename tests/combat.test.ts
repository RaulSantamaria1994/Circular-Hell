import { describe, expect, it } from "vitest";
import { clashAt, forecast, HIDDEN_GUARDIAN, PRECISE } from "../src/ai/forecast.ts";
import {
  type Action,
  addUnits,
  countUnits,
  decider,
  FACTIONS,
  forceOf,
  type GameState,
  guardsOf,
  legalActions,
  type PlayerId,
  RULES,
  remember,
  sideOf,
  type TacticId,
  type Units,
  viewFor,
  wallsOf,
} from "../src/engine/index.ts";
import { battleId } from "../src/ui/plan.ts";
import { isShared } from "../src/ui/useMatch.ts";
import {
  act,
  army,
  finish,
  lastEvent,
  openGame,
  place,
  reasonFor,
  sectorAt,
  withDice,
} from "./helpers.ts";

/** El jugador 0 (Baal) ataca desde su ciudadela el sector medio de enfrente. */
function siege(attack: Partial<Units>, defense: Partial<Units>, defender: PlayerId = 1) {
  const state = openGame();
  const home = place(sectorAt(state, 3, 0), 0, attack);
  const target = place(sectorAt(state, 2, 0), defender, defense);
  const march: Action = { type: "march", from: home.id, to: target.id, units: army(attack) };
  return { state, home, target, march };
}
const tactic = (...tactics: TacticId[]): Action => ({ type: "tactic", tactics });
const handOf = (state: GameState, side: "attack" | "defense") =>
  (state.battle?.hands[side] ?? []) as TacticId[];

describe("una batalla entre demonios", () => {
  const five = { imp: 2, colossus: 2, hound: 1 };

  it("primero elige quien ataca, después quien defiende, y entonces se juega la ronda", () => {
    const { state, target, march } = siege(five, five);
    let next = act(state, march);
    expect(next.battle).toMatchObject({ units: five, guards: 0, rounds: [] });
    expect([handOf(next, "attack").length, handOf(next, "defense").length]).toEqual([5, 5]);
    expect(decider(next)).toBe(0);
    const [mine] = handOf(next, "attack");
    next = act(next, tactic(mine));
    expect(decider(next)).toBe(1);
    expect(next.battle?.rounds).toHaveLength(0);
    const [other] = handOf(next, "defense");
    next = act(next, tactic(other));
    expect(next.battle?.rounds[0]).toMatchObject({
      attack: { tactic: mine },
      defense: { tactic: other },
    });
    expect(decider(next)).toBe(0);
    // Las bajas de la ronda ya no están en la siguiente, ni las tácticas jugadas.
    const [first] = next.battle?.rounds ?? [];
    expect(addUnits(next.battle?.units as Units, first.attack.losses)).toEqual(army(five));
    expect(addUnits(next.sectors[target.id].units, first.defense.losses)).toEqual(army(five));
    expect(handOf(next, "attack")).not.toContain(mine);
  });

  it("con las tres tácticas ordenadas de una vez se juega entera, igual que ronda a ronda", () => {
    const { state, march } = siege(five, five);
    const start = act(state, march);
    const [attack, defense] = [handOf(start, "attack"), handOf(start, "defense")].map((hand) =>
      hand.slice(0, RULES.battleRounds),
    );
    const whole = act(act(start, tactic(...attack)), tactic(...defense));
    expect(whole.battle).toBeNull();
    let step = start;
    for (let i = 0; step.battle; i++) step = act(act(step, tactic(attack[i])), tactic(defense[i]));
    expect(lastEvent(step, "battle")).toEqual(lastEvent(whole, "battle"));
  });

  it("mientras dura no se hace otra cosa, y solo valen las tácticas de la mano", () => {
    const { state, march } = siege(five, five);
    const next = act(state, march);
    expect(reasonFor(state, tactic("clash"))).toMatch(/ninguna batalla/);
    expect(reasonFor(next, { type: "endTurn" })).toMatch(/batalla/);
    expect(reasonFor(next, { type: "buy" })).toMatch(/batalla/);
    const [a, b, c, d] = handOf(next, "attack");
    const others = handOf(next, "defense").filter((id) => !handOf(next, "attack").includes(id));
    expect(reasonFor(next, tactic())).toMatch(/Elige/);
    expect(reasonFor(next, tactic(a, b, c, d))).toMatch(/Elige/);
    expect(reasonFor(next, tactic(a, a))).toMatch(/repetir/);
    if (others[0]) expect(reasonFor(next, tactic(others[0]))).toMatch(/No tienes/);
    expect(legalActions(next)).toHaveLength(5);
    // Ni entrar en batalla ni lo que pasa en ella se puede deshacer.
    expect(remember([], state, next)).toEqual([]);
    expect(remember([state], next, act(next, tactic(a)))).toEqual([]);
  });

  it("una batalla en curso ya se conoce por el número que tendrá en la crónica", () => {
    const { state, march } = siege({ colossus: 3 }, { colossus: 3 });
    let next = act(state, march);
    const ids = new Set<number>();
    while (next.battle) {
      ids.add(battleId(viewFor(next, 0)));
      next = act(next, tactic(handOf(next, decider(next) === 0 ? "attack" : "defense")[0]));
    }
    expect([...ids]).toEqual([lastEvent(next, "battle").id]);
  });

  it("con una sola táctica por jugar, se juega sin preguntar", () => {
    const { state, march } = siege({ colossus: 3 }, { colossus: 3 });
    let reached = 0;
    for (let seed = 1; seed <= 40; seed++) {
      let next = act({ ...state, rng: seed }, march);
      for (let i = 0; i < 4 && next.battle; i++) {
        const side = decider(next) === 0 ? "attack" : "defense";
        next = act(next, tactic(handOf(next, side)[0]));
      }
      expect(next.battle).toBeNull();
      if (lastEvent(next, "battle").rounds.length === RULES.battleRounds) reached++;
    }
    expect(reached).toBeGreaterThan(0);
  });

  it("dura tres rondas: si quedan defensores, el sector sigue siendo suyo", () => {
    const { state, home, target, march } = siege({ colossus: 5 }, { colossus: 5 });
    const next = withDice(
      state,
      march,
      (b) =>
        b.rounds.length === RULES.battleRounds &&
        !b.attackerWins &&
        countUnits(b.attack.losses) < 5,
    );
    const { attack, defense } = lastEvent(next, "battle");
    expect(next.sectors[target.id].owner).toBe(1);
    expect(next.sectors[target.id].units.colossus).toBe(5 - defense.losses.colossus);
    expect(next.sectors[home.id].units.colossus).toBe(5 - attack.losses.colossus);
    expect(next.sectors[target.id].units.colossus).toBeGreaterThan(0);
  });

  it("se conquista al matar a todos, sin retirada, y pasan los vivos", () => {
    const { state, home, target, march } = siege({ colossus: 4 }, { imp: 2 });
    place(sectorAt(state, 2, 1), 1, {});
    const next = withDice(state, march, (b) => b.attackerWins);
    const { attack, defense } = lastEvent(next, "battle");
    expect(defense.losses).toEqual(army({ imp: 2 }));
    expect(next.sectors[target.id]).toMatchObject({
      owner: 0,
      units: army({ colossus: 4 - attack.losses.colossus }),
    });
    expect(countUnits(next.sectors[home.id].units)).toBe(0);
    expect(next.players[0].dominion).toBe(0);
  });

  it("si mueren todos a la vez, el sector sigue siendo de quien defendía, vacío", () => {
    const { state, home, target, march } = siege({ colossus: 1 }, { colossus: 1 });
    const next = withDice(
      state,
      march,
      (b) => countUnits(b.attack.losses) === 1 && countUnits(b.defense.losses) === 1,
    );
    expect(lastEvent(next, "battle").attackerWins).toBe(false);
    expect(next.sectors[target.id]).toMatchObject({ owner: 1, units: army({}) });
    expect(countUnits(next.sectors[home.id].units)).toBe(0);
  });

  it("la crónica solo guarda las rondas de la última batalla", () => {
    const { state, march } = siege({ colossus: 2 }, { colossus: 5 });
    const once = finish(act(state, march));
    const from = place(sectorAt(once, 3, 0), 0, { imp: 1 });
    const again = finish(act(once, { ...march, from: from.id, units: army({ imp: 1 }) } as Action));
    const battles = again.events.filter((event) => event.type === "battle");
    expect(battles.map((battle) => battle.rounds.length > 0)).toEqual([false, true]);
  });
});

describe("lo que se ve de una batalla", () => {
  it("cada bando ve solo sus tácticas y sus órdenes, y los demás, ninguna", () => {
    const { state, march } = siege({ colossus: 3 }, { hound: 3 });
    const start = act(state, march);
    const chosen = handOf(start, "attack").slice(0, 2);
    const next = act(start, tactic(...chosen));
    const seen = ([0, 1, 2] as const).map((id) => viewFor(next, id).battle);
    expect(seen[0]?.orders.attack).toEqual(chosen);
    expect(seen[0]?.hands.defense).toEqual([null, null, null]);
    expect(seen[1]?.orders.attack).toEqual([null, null]);
    expect(seen[1]?.hands).toEqual({ attack: [null], defense: handOf(next, "defense") });
    expect(JSON.stringify(seen[2])).not.toMatch(new RegExp(handOf(start, "attack").join("|")));
    expect(([0, 1, 2] as const).map((id) => sideOf(next, id))).toEqual(["attack", "defense", null]);
  });

  it("solo se ordenan las tres de una vez si las dos personas comparten pantalla", () => {
    const { state, march } = siege({ colossus: 3 }, { hound: 3 });
    const next = act(state, march);
    expect(isShared(next, [true, true, false, false])).toBe(true);
    expect(isShared(next, [true, false, true, false])).toBe(false);
    expect(isShared(state, [true, true, true, true])).toBe(false);
  });
});

describe("defender sin tropas y con edificios", () => {
  it("un guardián lucha una ronda, y quien ataca elige sin que nadie responda", () => {
    const { state, home, target, march } = siege({ colossus: 3 }, {});
    Object.assign(target, { owner: null, guardian: 3 });
    const next = act(state, march);
    expect(next.battle).toMatchObject({ guards: 3, orders: { attack: [] } });
    // Su táctica ya está echada, pero no se dice cuál es.
    expect(viewFor(next, 0).battle?.orders.defense).toEqual([null]);
    expect(act(next, tactic(handOf(next, "attack")[0])).battle).toBeNull();

    const won = withDice(state, march, (b) => b.attackerWins);
    expect(lastEvent(won, "battle").rounds).toHaveLength(1);
    expect(won.sectors[target.id]).toMatchObject({ owner: 0, guardian: 0 });
    expect(won.players[0].dominion).toBe(0);
    const lost = withDice(state, march, (b) => !b.attackerWins && countUnits(b.attack.losses) < 3);
    expect(lost.sectors[target.id]).toMatchObject({ owner: null, guardian: 3 });
    expect(countUnits(lost.sectors[home.id].units)).toBeGreaterThan(0);
  });

  it("un Bastión vacío lucha como un guardián, con dos dados por nivel, y pasa a quien lo vence", () => {
    const { state, target, march } = siege({ hound: 4 }, {});
    Object.assign(target, { building: "bastion", level: 2 });
    expect(guardsOf(target)).toBe(2 * RULES.bastionGuards);
    const next = withDice(state, march, (b) => b.attackerWins);
    expect(lastEvent(next, "battle").rounds).toHaveLength(1);
    expect(next.sectors[target.id]).toMatchObject({ owner: 0, building: "bastion", level: 2 });
    target.units = army({ imp: 1 });
    expect(guardsOf(target)).toBe(0);
  });

  it("un Bastión da un escudo por nivel en cada ronda; los demás, solo en la primera", () => {
    const { state, target } = siege({ imp: 1 }, { imp: 1 });
    const walls = (building: "bastion" | "mine", level: number) => {
      Object.assign(target, { building, level });
      return [0, 1, 2].map((round) => wallsOf(target, round));
    };
    expect(walls("bastion", 2)).toEqual([2, 2, 2]);
    expect(walls("mine", 2)).toEqual([2, 0, 0]);
    const units = army({ imp: 1 });
    expect(forceOf(state, "defense", 1, units, target, 0).walls).toBe(2);
    expect(forceOf(state, "attack", 0, units, target, 0).walls).toBe(0);
  });

  it("en un sector vacío sin Bastión se entra sin batalla", () => {
    const { state, target, march } = siege({ imp: 1 }, {});
    Object.assign(target, { building: "mine", level: 2 });
    const next = act(state, march);
    expect(next.battle).toBeNull();
    expect(next.sectors[target.id]).toMatchObject({ owner: 0, building: "mine" });
  });

  it("los poderes mejoran las tropas de su dueño, y la Forja y Furia le repiten fallos", () => {
    const { state, target } = siege({}, {});
    state.players[1].powers = ["colossi", "hounds", "fury", "hide"];
    Object.assign(sectorAt(state, 2, 4), { owner: 1, building: "forge", level: 2 });
    const units = army({ imp: 1 });
    expect(forceOf(state, "attack", 1, units, target, 0)).toMatchObject({
      elite: ["colossus", "hound"],
      rerolls: 3,
      walls: 0,
    });
    // Piel de piedra protege en la primera ronda, y solo a las tropas que defienden.
    const walls = [0, 1, 2].map(
      (round) => forceOf(state, "defense", 1, units, target, round).walls,
    );
    expect(walls).toEqual([1, 0, 0]);
    expect(forceOf(state, "attack", 0, units, target, 0)).toMatchObject({ elite: [], rerolls: 0 });
    // Un Bastión vacío no usa nada de eso.
    Object.assign(target, { building: "bastion", level: 1 });
    expect(forceOf(state, "defense", 1, army({}), target, 0)).toMatchObject({
      units: army({ colossus: RULES.bastionGuards }),
      elite: [],
      rerolls: 0,
      walls: 1,
    });
  });
});

describe("lo que deja una batalla", () => {
  it("el Coliseo da cartas a quien vence, al atacar o al defender, sin pasar de la mano", () => {
    const won = siege({ colossus: 4 }, { imp: 1 });
    Object.assign(sectorAt(won.state, 2, 4), { owner: 0, building: "arena", level: 2 });
    const next = withDice(won.state, won.march, (b) => b.attackerWins);
    const cards = 2 * RULES.arenaCards;
    expect(lastEvent(next, "battle")).toMatchObject({ cards, spoils: FACTIONS.baal.plunder });
    expect(next.players[0].hand).toHaveLength(cards);

    const held = siege({ imp: 1 }, { colossus: 3 });
    Object.assign(sectorAt(held.state, 2, 4), { owner: 1, building: "arena", level: 2 });
    held.state.players[1].hand = Array(RULES.handLimit - 1).fill("gear");
    const kept = withDice(held.state, held.march, (b) => !b.attackerWins);
    expect(lastEvent(kept, "battle").cards).toBe(1);
    expect(kept.players[1].hand).toHaveLength(RULES.handLimit);
  });

  it("Baal saquea al ganar atacando, y Belcebú cobra por sus muertos hasta un tope", () => {
    const { state, march } = siege({ colossus: 5 }, { imp: 3 }, 2);
    const next = withDice(state, march, (b) => b.attackerWins);
    expect(next.players[0].souls).toBe(20 + FACTIONS.baal.plunder);
    expect(next.players[2].souls).toBe(20 + FACTIONS.belcebu.soulsPerBattle);
    const lost = withDice(
      state,
      march,
      (b) => !b.attackerWins && countUnits(b.defense.losses) === 1,
    );
    expect(lost.players[0].souls).toBe(20);
    expect(lost.players[2].souls).toBe(21);
  });
});

describe("el pronóstico", () => {
  it("coincide con lo que pasa en el motor si los dos eligen al azar", () => {
    for (const [attack, defense, guardian] of [
      [{ colossus: 2, hound: 2 }, { imp: 2, colossus: 1 }, 0],
      [{ hound: 2, imp: 1 }, {}, 2],
    ] as const) {
      const { state, target, march } = siege(attack, defense);
      if (guardian) Object.assign(target, { owner: null, guardian });
      const { win } = forecast(clashAt(viewFor(state, 0), 0, army(attack), target), PRECISE);
      let wins = 0;
      const battles = 1500;
      for (let i = 0; i < battles; i++) {
        let next = act({ ...state, rng: i * 7919 }, march);
        for (let step = i; next.battle; step += 5) {
          const options = legalActions(next);
          next = act(next, options[step % options.length]);
        }
        if (lastEvent(next, "battle").attackerWins) wins++;
      }
      expect(Math.abs(wins / battles - win)).toBeLessThan(0.07);
    }
  }, 20_000);

  it("da al menos la mitad de las veces el Trono a cinco Colosos", () => {
    const { state } = siege({ colossus: 5 }, {});
    const throne = state.sectors.find((s) => s.terrain === "throne");
    if (!throne) throw new Error("No hay Trono.");
    throne.guardian = RULES.throneGuardian;
    const clash = clashAt(viewFor(state, 0), 0, army({ colossus: 5 }), throne);
    expect(clash.guards).toBe(RULES.throneGuardian);
    expect(forecast(clash, PRECISE).win).toBeGreaterThanOrEqual(0.5);
  });

  it("es siempre el mismo para el mismo caso, y no revela lo que hay en un sector oculto", () => {
    const { state, target } = siege({ colossus: 3 }, {});
    Object.assign(target, { owner: null, guardian: 1, revealed: false });
    const guess = () => clashAt(viewFor(state, 0), 0, army({ colossus: 3 }), target);
    const clash = guess();
    expect(clash.guards).toBe(HIDDEN_GUARDIAN[2]);
    target.guardian = 3;
    expect(guess()).toEqual(clash);
    expect(forecast(clash)).toEqual(forecast(structuredClone(clash)));
  });
});
