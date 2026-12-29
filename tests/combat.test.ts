import { describe, expect, it } from "vitest";
import {
  type Action,
  alliesOf,
  type BattleCardId,
  baseStrength,
  battleOdds,
  cardStrength,
  countUnits,
  EFFECTS,
  FACTIONS,
  type GameState,
  type PlayerId,
  RULES,
  type Units,
} from "../src/engine/index.ts";
import { act, army, lastEvent, openGame, place, sectorAt, withDice } from "./helpers.ts";

/** El jugador 0 (Baal) ataca desde su ciudadela el sector medio de enfrente. */
function siege(attack: Partial<Units>, defense: Partial<Units>, defender: PlayerId = 1) {
  const state = openGame();
  const home = place(sectorAt(state, 3, 0), 0, attack);
  const target = place(sectorAt(state, 2, 0), defender, defense);
  const march: Action = { type: "march", from: home.id, to: target.id, units: army(attack) };
  return { state, home, target, march };
}

const totals = (state: GameState) => {
  const { attack, defense } = lastEvent(state, "battle");
  return attack.total - defense.total;
};

describe("defender", () => {
  it("un Bastión protege los sectores vecinos de su dueño, y el giro cambia cuáles son", () => {
    const { state, target } = siege({ imp: 1 }, { imp: 1 });
    const defense = () => baseStrength(state, "defense", 1, target.units, target);
    const fort = place(sectorAt(state, 3, 1), 1, {});
    Object.assign(fort, { building: "bastion", level: 1 });
    expect(defense()).toBe(1);
    state.rotation[3] = -1;
    expect(defense()).toBe(1 + RULES.bastionReach[1]);
    fort.level = 2;
    expect(defense()).toBe(1 + RULES.bastionReach[2]);
    fort.owner = 2;
    expect(defense()).toBe(1);
  });

  it("los Bastiones vecinos se suman, y no ayudan al atacar ni en un sector vacío", () => {
    const { state, target, march } = siege({ imp: 1 }, { imp: 1 });
    for (const index of [1, 7])
      Object.assign(place(sectorAt(state, 2, index), 1, {}), { building: "bastion", level: 1 });
    expect(baseStrength(state, "defense", 1, target.units, target)).toBe(
      1 + 2 * RULES.bastionReach[1],
    );
    expect(baseStrength(state, "attack", 1, target.units, target)).toBe(1);
    target.units = army({});
    expect(act(state, march).sectors[target.id].owner).toBe(0);
  });

  it("Refuerzos suma por cada ejército vecino, y solo al defender", () => {
    const { state, target } = siege({ imp: 1 }, { imp: 1 });
    place(sectorAt(state, 2, 1), 1, { imp: 1 });
    place(sectorAt(state, 2, 7), 1, {});
    place(sectorAt(state, 1, 0), 2, { imp: 1 });
    expect(alliesOf(state, target)).toBe(1);
    const imps = army({ imp: 1 });
    expect(cardStrength("rescue", "defense", imps, 2)).toBe(2 * EFFECTS.rescuePerArmy);
    expect(cardStrength("rescue", "attack", imps, 2)).toBe(0);
  });

  const revenge = (attack: Partial<Units>, attackCard: BattleCardId | null) => {
    const { state, target, march } = siege(attack, { imp: 1 });
    state.players[0].hand = attackCard ? [attackCard] : [];
    state.players[1].hand = ["revenge"];
    let next = act(state, march);
    if (attackCard) next = act(next, { type: "battleCard", card: attackCard });
    next = act(next, { type: "battleCard", card: "revenge" });
    expect(lastEvent(next, "battle").attackerWins).toBe(true);
    return next.sectors[target.id].units;
  };

  it("Represalia sustituye a la baja por ganar por poco", () => {
    const { state, target, march } = siege({ imp: 4 }, { imp: 1 });
    state.players[1].hand = ["revenge"];
    const choice = { type: "battleCard", card: "revenge" } as const;
    const next = withDice(act(state, march), choice, ({ attack, defense, attackerWins }) => {
      return attackerWins && attack.total - defense.total <= RULES.pyrrhicMargin;
    });
    expect(countUnits(next.sectors[target.id].units)).toBe(2);
  });

  it("Represalia mata a la mitad de los atacantes si gana quien ataca, nunca al último", () => {
    expect(revenge({ colossus: 5 }, null)).toEqual(army({ colossus: 2 }));
    expect(revenge({ champion: 1 }, "smash")).toEqual(army({ champion: 1 }));
    expect(revenge({ colossus: 5 }, "fodder")).toEqual(army({ colossus: 5 }));
    expect(revenge({ colossus: 5 }, "silence")).toEqual(army({ colossus: 5 }));
  });
});

describe("batalla", () => {
  it("suma el daño fijo de cada tropa, la facción y el Bastión", () => {
    const { state, target } = siege({}, {});
    const units = army({ imp: 1, hound: 1, colossus: 1 });
    expect(baseStrength(state, "attack", 1, units, target)).toBe(7);
    expect(baseStrength(state, "attack", 0, units, target)).toBe(8);
    Object.assign(target, { building: "bastion", level: 1 });
    expect(baseStrength(state, "defense", 1, units, target)).toBe(7 + RULES.bastionDefense[1]);
    target.level = 2;
    state.players[1].elite = ["imp", "hound", "colossus"];
    expect(baseStrength(state, "defense", 1, units, target)).toBe(10 + RULES.bastionDefense[2]);
  });

  it("la Forja suma su nivel a los ejércitos de su dueño, no a un Bastión vacío", () => {
    const { state, target } = siege({}, {});
    Object.assign(sectorAt(state, 2, 4), { owner: 1, building: "forge", level: 2 });
    expect(baseStrength(state, "attack", 1, army({ imp: 1 }), target)).toBe(3);
    expect(baseStrength(state, "attack", 3, army({ imp: 1 }), target)).toBe(1);
    Object.assign(target, { building: "bastion", level: 1 });
    expect(baseStrength(state, "defense", 1, army({}), target)).toBe(RULES.bastionDefense[1]);
  });

  it("el Coliseo da cartas al vencer a otro demonio, y ninguna batalla da Dominio", () => {
    const { state, march } = siege({ colossus: 3 }, { imp: 1 });
    Object.assign(sectorAt(state, 2, 4), { owner: 0, building: "arena", level: 2 });
    state.players[0].hand = [];
    const next = withDice(state, march, (b) => b.attackerWins);
    const cards = 2 * RULES.arenaCards;
    expect(lastEvent(next, "battle")).toMatchObject({ cards, spoils: FACTIONS.baal.plunder });
    expect(next.players[0].hand).toHaveLength(cards);
    expect(next.players[0].dominion).toBe(0);
  });

  it("el Coliseo también cuenta al rechazar a otro demonio, y no pasa del límite de la mano", () => {
    const { state, march } = siege({ imp: 1 }, { colossus: 3 });
    Object.assign(sectorAt(state, 2, 4), { owner: 1, building: "arena", level: 2 });
    state.players[1].hand = Array(RULES.handLimit - 1).fill("tithe");
    const pass = { type: "battleCard", card: null } as const;
    const next = withDice(act(state, march), pass, (b) => !b.attackerWins);
    expect(lastEvent(next, "battle").cards).toBe(1);
    expect(next.players[1].hand).toHaveLength(RULES.handLimit);
  });

  it("un edificio suma a quien defiende su sector, pero no a un sector vacío", () => {
    const { state, target, march } = siege({ imp: 1 }, { imp: 1 });
    Object.assign(target, { building: "mine", level: 2 });
    const defense = 1 + 2 * RULES.buildingDefense;
    expect(baseStrength(state, "defense", 1, target.units, target)).toBe(defense);
    expect(baseStrength(state, "attack", 1, target.units, target)).toBe(1);
    target.units = army({});
    expect(act(state, march).sectors[target.id]).toMatchObject({ owner: 0, building: "mine" });
  });

  it("un Verdugo vencedor mata una tropa más y Moloch suma +2 solo al atacar", () => {
    const { state, target, march } = siege({ reaver: 2, colossus: 2 }, { imp: 3 });
    place(sectorAt(state, 1, 0), 1, {});
    const next = withDice(state, march, (b) => b.attackerWins);
    expect(lastEvent(next, "battle").defense.losses).toEqual(army({ imp: 3 }));
    const moloch = army({ champion: 1 });
    expect(baseStrength(state, "attack", 0, moloch, target)).toBe(8);
    expect(baseStrength(state, "defense", 0, moloch, target)).toBe(5);
    expect(baseStrength(state, "attack", 1, moloch, target)).toBe(5);
  });

  it("quien suma más se queda el sector", () => {
    const { state, home, target, march } = siege({ imp: 3, hound: 2 }, { imp: 2 });
    const next = withDice(
      state,
      march,
      (b) => b.attackerWins && b.attack.total - b.defense.total > 2,
    );
    expect(next.sectors[target.id]).toMatchObject({ owner: 0, units: { imp: 3, hound: 2 } });
    expect(countUnits(next.sectors[home.id].units)).toBe(0);
  });

  it("una victoria por 2 o menos cuesta la tropa más débil, y nunca la última", () => {
    const close = (b: {
      attackerWins: boolean;
      attack: { total: number };
      defense: { total: number };
    }) => b.attackerWins && b.attack.total - b.defense.total <= 2;
    const many = siege({ imp: 1, hound: 1 }, { hound: 1 });
    const won = withDice(many.state, many.march, close);
    expect(won.sectors[many.target.id].units).toEqual(army({ hound: 1 }));
    const alone = siege({ hound: 1 }, { hound: 1 });
    const survived = withDice(alone.state, alone.march, close);
    expect(survived.sectors[alone.target.id].units).toEqual(army({ hound: 1 }));
  });

  it("el empate es del defensor", () => {
    const { state, target, march } = siege({ hound: 1 }, { hound: 1 });
    const next = withDice(state, march, (b) => b.attack.total === b.defense.total);
    expect(totals(next)).toBe(0);
    expect(next.sectors[target.id].owner).toBe(1);
    expect(next.players[0].dominion).toBe(0);
  });

  it("el atacante derrotado pierde la mitad, redondeando hacia arriba, y vuelve", () => {
    const { state, home, march } = siege({ imp: 2, hound: 1 }, { colossus: 2 });
    const next = withDice(state, march, (b) => !b.attackerWins);
    expect(next.sectors[home.id].units).toEqual(army({ hound: 1 }));
  });

  it("el defensor derrotado se retira a un sector propio vecino", () => {
    const { state, march } = siege({ colossus: 3 }, { imp: 2, hound: 1 });
    const refuge = place(sectorAt(state, 2, 1), 1, { imp: 1 });
    const next = withDice(state, march, (b) => b.attackerWins);
    expect(next.sectors[refuge.id].units).toEqual(army({ imp: 1, hound: 1 }));
    expect(lastEvent(next, "battle").retreat).toBe(refuge.id);
  });

  it("sin refugio mueren todos, y sin sitio muere lo que sobra", () => {
    const lost = siege({ colossus: 3 }, { imp: 2, hound: 1 });
    const alone = withDice(lost.state, lost.march, (b) => b.attackerWins);
    expect(countUnits(lastEvent(alone, "battle").defense.losses)).toBe(3);

    const crowded = siege({ colossus: 3 }, { imp: 1, hound: 3 });
    const refuge = place(sectorAt(crowded.state, 2, 1), 1, { imp: 4 });
    const next = withDice(crowded.state, crowded.march, (b) => b.attackerWins);
    expect(countUnits(next.sectors[refuge.id].units)).toBe(5);
    expect(countUnits(lastEvent(next, "battle").defense.losses)).toBe(3);
  });

  it("un Bastión vacío se defiende solo y pasa al conquistador", () => {
    const { state, target, march } = siege({ hound: 2 }, {});
    Object.assign(target, { building: "bastion", level: 1 });
    const next = withDice(state, march, (b) => b.attackerWins);
    expect(next.sectors[target.id]).toMatchObject({ owner: 0, building: "bastion" });
  });

  it("vencer a un guardián no da Dominio y perder lo deja en su sitio", () => {
    const { state, target, march } = siege({ imp: 3 }, {});
    Object.assign(target, { owner: null, guardian: 3 });
    const won = withDice(state, march, (b) => b.attackerWins);
    expect(won.players[0].dominion).toBe(0);
    expect(won.sectors[target.id].guardian).toBe(0);
    const lost = withDice(state, march, (b) => !b.attackerWins);
    expect(lost.sectors[target.id]).toMatchObject({ owner: null, guardian: 3 });
  });

  it("Baal saquea al ganar atacando y Belcebú cobra por sus muertos", () => {
    const { state, march } = siege({ colossus: 3 }, { imp: 3 }, 2);
    const next = withDice(state, march, (b) => b.attackerWins);
    expect(next.players[0].souls).toBe(21);
    expect(next.players[2].souls).toBe(23);
  });
});

describe("cartas de combate", () => {
  const duel = (attackCard: "fury" | "curse" | "loaded" | "fodder" | null, hand: string[]) => {
    const { state, march } = siege({ imp: 2, hound: 1 }, { imp: 2, hound: 1 });
    state.players[0].hand = ["fury", "curse", "loaded", "fodder"];
    state.players[1].hand = hand as GameState["players"][0]["hand"];
    return act(act(state, march), { type: "battleCard", card: attackCard });
  };

  it("los dos bandos eligen, primero quien ataca", () => {
    const waiting = duel("fury", ["smash"]);
    expect(waiting.battle?.step).toBe("defender");
    const done = act(waiting, { type: "battleCard", card: "smash" });
    const { attack, defense } = lastEvent(done, "battle");
    expect(attack.total).toBe(attack.base + attack.die + 2);
    expect(defense.total).toBe(defense.base + defense.die + 4);
    expect(done.players[1].souls).toBe(17);
    expect(done.discard).toEqual(["fury", "smash"]);
  });

  it("un defensor sin cartas no detiene la batalla", () => {
    expect(duel(null, []).battle).toBeNull();
  });

  it("Maldición fija el dado rival en 1 y Dados cargados se queda el mejor", () => {
    for (let i = 0; i < 20; i++) {
      const { state, march } = siege({ hound: 2 }, { hound: 1 });
      state.rng = i;
      state.players[0].hand = ["curse", "loaded"];
      const pending = act(state, march);
      const cursed = lastEvent(act(pending, { type: "battleCard", card: "curse" }), "battle");
      expect(cursed.defense.die).toBe(1);
      const loaded = lastEvent(act(pending, { type: "battleCard", card: "loaded" }), "battle");
      expect(loaded.attack.dice).toHaveLength(2);
      expect(loaded.attack.die).toBe(Math.max(...loaded.attack.dice));
    }
  });

  it("Carne de cañón evita las bajas propias", () => {
    const { state, home, march } = siege({ imp: 2 }, { colossus: 3 });
    state.players[0].hand = ["fodder"];
    const next = act(act(state, march), { type: "battleCard", card: "fodder" });
    expect(lastEvent(next, "battle").attackerWins).toBe(false);
    expect(next.sectors[home.id].units).toEqual(army({ imp: 2 }));
  });
});

describe("más cartas de combate", () => {
  /** Ataca con la carta dada contra un defensor que responde con la suya. */
  const clash = (
    attackCard: BattleCardId | null,
    defenseCard: BattleCardId | null,
    attack: Partial<Units> = { imp: 2, hound: 1 },
    defense: Partial<Units> = { imp: 2, hound: 1 },
    rng = 1,
  ) => {
    const { state, march, target } = siege(attack, defense);
    state.rng = rng;
    state.players[0].hand = attackCard ? [attackCard] : [];
    state.players[1].hand = defenseCard ? [defenseCard] : [];
    let next = act(state, march);
    if (next.battle?.step === "attacker")
      next = act(next, { type: "battleCard", card: attackCard });
    if (next.battle) next = act(next, { type: "battleCard", card: defenseCard });
    const event = lastEvent(next, "battle");
    const bonus = (side: typeof event.attack) => side.total - side.base - side.die;
    return { next, target, event, bonus: [bonus(event.attack), bonus(event.defense)] };
  };

  it("Emboscada solo suma al defender; Estampida y Enjambre cuentan tropas propias", () => {
    expect(clash("ambush", "ambush").bonus).toEqual([0, EFFECTS.ambush]);
    expect(clash("stampede", "swarm").bonus).toEqual([2, 2]);
  });

  it("Silencio anula la carta rival, y dos Silencios no hacen nada", () => {
    const one = clash("silence", "smash");
    expect(one.bonus).toEqual([0, 0]);
    expect(one.event.defense.card).toBe("smash");
    expect(one.next.players[1].souls).toBe(17);
    expect(clash("silence", "silence").bonus).toEqual([0, 0]);
    expect(battleOdds(0, 0, "silence", "curse").win).toBeCloseTo(battleOdds(0, 0).win);
  });

  it("Sin cuartel mata a todos los vencidos, salvo con Carne de cañón", () => {
    const { event } = clash("carnage", null, { colossus: 3 }, { imp: 2, hound: 2 });
    expect(event.defense.losses).toEqual(army({ imp: 2, hound: 2 }));
    const saved = clash(null, "fodder", { colossus: 3 }, { imp: 2 });
    expect(saved.event.attackerWins).toBe(true);
    const both = siege({ colossus: 3 }, { imp: 2 });
    both.state.players[0].hand = ["carnage"];
    both.state.players[1].hand = ["fodder"];
    const refuge = place(sectorAt(both.state, 2, 1), 1, {});
    const chosen = act(act(both.state, both.march), { type: "battleCard", card: "carnage" });
    const done = act(chosen, { type: "battleCard", card: "fodder" });
    expect(done.sectors[refuge.id].units).toEqual(army({ imp: 2 }));
  });

  it("Botín paga al ganador, también si defiende", () => {
    expect(clash(null, "spoils", { imp: 1 }, { colossus: 3 }).next.players[1].souls).toBe(23);
    expect(clash("spoils", null, { imp: 1 }, { colossus: 3 }).next.players[0].souls).toBe(20);
  });
});

describe("probabilidades", () => {
  it("coinciden con las tiradas del motor", () => {
    const { state, march } = siege({ hound: 1 }, { imp: 2 });
    const odds = battleOdds(3, 2);
    let wins = 0;
    const rolls = 4000;
    for (let i = 0; i < rolls; i++)
      if (lastEvent(act({ ...state, rng: i * 7919 }, march), "battle").attackerWins) wins++;
    expect(wins / rolls).toBeCloseTo(odds.win, 1);
    expect(odds.win).toBeCloseTo(21 / 36);
  });

  it("suman bien con cartas", () => {
    expect(battleOdds(0, 0, "smash", null).win).toBeCloseTo(33 / 36);
    expect(battleOdds(0, 0, "curse", null).win).toBeCloseTo(5 / 6);
    expect(battleOdds(0, 0, null, "curse").win).toBe(0);
    expect(battleOdds(10, 0).win).toBeCloseTo(1);
    const armies = { attack: army({ hound: 2 }), defense: army({ imp: 4 }) };
    expect(battleOdds(0, 0, "stampede", "swarm", { ...armies, allies: 0 }).win).toBeCloseTo(
      battleOdds(0, 0).win,
    );
  });
});
