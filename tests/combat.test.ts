import { describe, expect, it } from "vitest";
import {
  type Action,
  baseStrength,
  battleOdds,
  countUnits,
  type GameState,
  type PlayerId,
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

describe("batalla", () => {
  it("suma el daño fijo de cada tropa, la facción y el Bastión", () => {
    const { state, target } = siege({}, {});
    const units = army({ imp: 1, hound: 1, colossus: 1 });
    expect(baseStrength(state, "attack", 1, units, target)).toBe(7);
    expect(baseStrength(state, "attack", 0, units, target)).toBe(8);
    target.building = "bastion";
    expect(baseStrength(state, "defense", 1, units, target)).toBe(10);
    state.players[1].upgrades = ["claws", "fangs", "obsidian", "walls"];
    expect(baseStrength(state, "defense", 1, units, target)).toBe(15);
  });

  it("quien suma más se queda el sector y gana Dominio si ataca a otro demonio", () => {
    const { state, home, target, march } = siege({ imp: 3, hound: 2 }, { imp: 2 });
    const next = withDice(
      state,
      march,
      (b) => b.attackerWins && b.attack.total - b.defense.total > 2,
    );
    expect(next.sectors[target.id]).toMatchObject({ owner: 0, units: { imp: 3, hound: 2 } });
    expect(countUnits(next.sectors[home.id].units)).toBe(0);
    expect(next.players[0].dominion).toBe(1);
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
    target.building = "bastion";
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
  });
});
