import { describe, expect, it } from "vitest";
import {
  type Action,
  baseStrength,
  battleOdds,
  countUnits,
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
    state.players[1].hand = Array(RULES.handLimit - 1).fill("gear");
    const next = withDice(state, march, (b) => !b.attackerWins);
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

  it("van de lo imposible a lo seguro", () => {
    expect(battleOdds(0, 0).win).toBeCloseTo(15 / 36);
    expect(battleOdds(0, 6).win).toBe(0);
    expect(battleOdds(10, 0).win).toBeCloseTo(1);
  });
});
