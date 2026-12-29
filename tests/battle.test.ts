import { describe, expect, it } from "vitest";
import {
  type BattleRound,
  BEATS,
  drawTactics,
  type Face,
  type Force,
  faceOf,
  isRouted,
  nextRandom,
  playRound,
  type Side,
  type Stance,
  TACTIC_IDS,
  TACTICS,
  type TacticId,
  type Units,
  type UnitType,
  versionOf,
} from "../src/engine/index.ts";
import { army } from "./helpers.ts";

const force = (units: Partial<Units>, change: Partial<Force> = {}): Force => ({
  units: army(units),
  elite: [],
  rerolls: 0,
  walls: 0,
  ...change,
});
interface Setup {
  units: Partial<Units>;
  tactic: TacticId;
  /** Lo que sale en sus dados: Diablillos, Colosos y Cerberos, en ese orden. */
  dice: Face[];
  change?: Partial<Force>;
}

/** Juega una ronda con los dados que se piden. */
function round(attack: Setup, defense: Setup): BattleRound {
  const forces = {
    attack: force(attack.units, attack.change),
    defense: force(defense.units, defense.change),
  };
  const tactics = { attack: attack.tactic, defense: defense.tactic };
  const faces = (side: Side, result: BattleRound) => result[side].dice.map((die) => die.face);
  for (let rng = 1; rng < 200_000; rng++) {
    const result = playRound({ rng }, forces, tactics);
    if (
      faces("attack", result).join() === attack.dice.join() &&
      faces("defense", result).join() === defense.dice.join()
    )
      return result;
  }
  throw new Error("No sale esa tirada.");
}
const miss = (count: number): Face[] => Array(count).fill("miss");

describe("los dados", () => {
  const faces = (unit: UnitType, elite = false) =>
    [1, 2, 3, 4, 5, 6].map((value) => faceOf(unit, value, elite));
  it("cada tropa tiene los suyos, y mejorada el 3 es un ataque", () => {
    expect(faces("imp")).toEqual(["miss", "miss", "miss", "either", "both", "attack"]);
    expect(faces("colossus")).toEqual(["miss", "miss", "miss", "guard", "attack", "attack"]);
    expect(faces("hound")).toEqual(["miss", "miss", "miss", "support", "attack", "attack"]);
    for (const unit of ["imp", "colossus", "hound"] as const)
      expect(faces(unit, true)).toEqual(faces(unit).with(2, "attack"));
  });

  it("cada Forja vuelve a tirar un fallo por ronda, primero de Colosos y Cerberos", () => {
    const rate = (unit: UnitType, rerolls: number) => {
      const holder = { rng: 9 };
      let misses = 0;
      const mine = force({ imp: 1, [unit]: 1 }, { rerolls });
      const tactics = { attack: "clash", defense: "clash" } as const;
      for (let i = 0; i < 4000; i++) {
        const { dice } = playRound(holder, { attack: mine, defense: mine }, tactics).attack;
        if (dice.find((die) => die.unit === unit)?.face === "miss") misses++;
      }
      return misses / 4000;
    };
    expect(rate("colossus", 0)).toBeCloseTo(1 / 2, 1);
    expect(rate("colossus", 1)).toBeCloseTo(1 / 4, 1);
    expect(rate("hound", 1)).toBeCloseTo(1 / 4, 1);
  });
});

describe("la superioridad", () => {
  const one: Record<Stance, TacticId> = { offense: "clash", defense: "line", maneuver: "column" };
  const imp = { units: { imp: 1 } };
  it("ofensiva vence a maniobra, maniobra a defensiva y defensiva a ofensiva", () => {
    expect(BEATS).toEqual({ offense: "maneuver", maneuver: "defense", defense: "offense" });
    for (const [strong, weak] of Object.entries(BEATS) as [Stance, Stance][]) {
      const result = round(
        { ...imp, tactic: one[strong], dice: miss(1) },
        { ...imp, tactic: one[weak], dice: ["both"] },
      );
      expect(result.superior).toBe("attack");
      expect([result.attack.beaten, result.defense.beaten]).toEqual([false, true]);
    }
  });

  it("si ninguna vence, decide quién apoya más, y en un empate no la tiene nadie", () => {
    const tactic = "clash";
    const superior = (attack: Face, defense: Face) =>
      round({ ...imp, tactic, dice: [attack] }, { ...imp, tactic, dice: [defense] }).superior;
    expect(superior("both", "attack")).toBe("attack");
    expect(superior("miss", "either")).toBe("defense");
    expect(superior("both", "either")).toBeNull();
  });

  it("el 4 de la ligera apoya si la superioridad está en juego y defiende si ya está decidida", () => {
    const rival = { ...imp, dice: miss(1) };
    const mine = { ...imp, tactic: "clash", dice: ["either"] as Face[] } as const;
    expect(round(mine, { ...rival, tactic: "clash" }).attack).toMatchObject({
      guard: 0,
      support: 1,
    });
    expect(round(mine, { ...rival, tactic: "column" }).attack).toMatchObject({
      guard: 1,
      support: 0,
    });
  });
});

describe("las bajas", () => {
  it("cada ataque sin parar mata una tropa, por vueltas y en el orden de la táctica", () => {
    // Asalto directo de un solo Cerbero suma un ataque: aquí son tres.
    const { defense } = round(
      { units: { hound: 1, colossus: 1 }, tactic: "charge", dice: ["attack", "attack"] },
      { units: { imp: 2, colossus: 1, hound: 1 }, tactic: "column", dice: miss(4) },
    );
    expect(defense.losses).toEqual(army({ imp: 1, hound: 1, colossus: 1 }));
  });

  it("los escudos de los edificios paran ataques, y no mueren más tropas de las que hay", () => {
    const attack: Setup = {
      units: { colossus: 3 },
      tactic: "line",
      dice: ["attack", "attack", "attack"],
    };
    const weak: Setup = { units: { imp: 1 }, tactic: "line", dice: miss(1) };
    expect(round(attack, weak).defense.losses.imp).toBe(1);
    const strong = { ...weak, change: { walls: 3 } };
    expect(round(attack, strong).defense).toMatchObject({ guard: 3, losses: army({}) });
  });
});

describe("lo que hacen las tácticas", () => {
  /** Quien ataca vence con su táctica. `foe` es lo que lleva y saca el rival. */
  const versus: Record<Stance, TacticId> = {
    offense: "column",
    defense: "clash",
    maneuver: "volley",
  };
  const play = (
    tactic: TacticId,
    units: Partial<Units>,
    dice: Face[],
    foe: Partial<Units>,
    rolled: Face[],
  ) =>
    round(
      { units, tactic, dice },
      { units: foe, tactic: versus[TACTICS[tactic].stance], dice: rolled },
    );

  it("se juega la primera versión que permiten las tropas vivas, y sin ninguna no hace efecto", () => {
    const version = (tactic: TacticId, units: Partial<Units>) => versionOf(tactic, army(units))?.id;
    expect(version("charge", { hound: 2 })).toBe("stampede");
    expect(version("charge", { hound: 1, imp: 4 })).toBe("spearhead");
    expect(version("charge", { imp: 5 })).toBeUndefined();
    const { attack } = play("charge", { imp: 1 }, ["attack"], { imp: 2 }, miss(2));
    expect(attack).toMatchObject({ version: null, attack: 1 });
  });

  it("vencida no hace efecto", () => {
    const { attack } = round(
      { units: { hound: 1 }, tactic: "charge", dice: ["attack"] },
      { units: { imp: 1 }, tactic: "volley", dice: miss(1) },
    );
    expect(attack).toMatchObject({ version: "spearhead", beaten: true, attack: 1 });
  });

  it("las de escudos", () => {
    const foe = { colossus: 1 };
    const guard = (tactic: TacticId, units: Partial<Units>, dice: Face[]) =>
      play(tactic, units, dice, foe, miss(1)).attack.guard;
    expect(guard("volley", { imp: 3 }, miss(3))).toBe(3);
    expect(guard("volley", { imp: 1 }, miss(1))).toBe(1);
    expect(guard("screen", { imp: 3 }, miss(3))).toBe(2);
    const together = play("ranks", { imp: 1, colossus: 1 }, miss(2), { colossus: 3 }, [
      "attack",
      "attack",
      "attack",
    ]);
    // Tres ataques contra una defensa solidaria matan una sola tropa; sin ella, dos.
    expect(together.attack.losses.imp + together.attack.losses.colossus).toBe(1);
    const shields = play("ranks", { colossus: 1, hound: 1 }, miss(2), { colossus: 2 }, [
      "attack",
      "attack",
    ]);
    expect(shields.attack.losses).toEqual(army({ hound: 0, colossus: 1 }));
  });

  it("las de ataque", () => {
    const foe = { colossus: 1 };
    const total = (tactic: TacticId, units: Partial<Units>, dice: Face[], rolled = miss(1)) =>
      play(tactic, units, dice, foe, rolled).attack;
    expect(total("clash", { colossus: 2 }, ["attack", "guard"])).toMatchObject({
      version: "unstoppable",
      attack: 2,
      guard: 2,
    });
    expect(total("clash", { colossus: 1 }, ["guard"])).toMatchObject({ attack: 1, guard: 1 });
    // Se duplican los dos ataques de Coloso, no el de Cerbero.
    expect(total("hammer", { colossus: 2, hound: 1 }, ["attack", "attack", "attack"]).attack).toBe(
      5,
    );
    expect(total("charge", { hound: 2 }, miss(2)).attack).toBe(2);
    expect(total("charge", { hound: 1 }, miss(1)).attack).toBe(1);
    expect(total("line", { colossus: 2 }, ["attack", "miss"], ["attack"]).attack).toBe(2);
  });

  it("Primer golpe mata antes de que el rival use su dado", () => {
    const { attack, defense } = play("strike", { hound: 1 }, ["attack"], { colossus: 1 }, [
      "attack",
    ]);
    expect(defense.losses.colossus).toBe(1);
    expect(defense.dice[0].lost).toBe(true);
    expect(attack.losses.hound).toBe(0);
  });

  it("las que quitan dados anulan los mejores del rival, y la Falsa retirada se lo queda", () => {
    const foe = { colossus: 3 };
    const rolled: Face[] = ["guard", "attack", "attack"];
    const left = (tactic: TacticId, units: Partial<Units>, dice: Face[]) => {
      const { attack, defense } = play(tactic, units, dice, foe, rolled);
      return [defense.attack, defense.guard, attack.attack];
    };
    expect(left("distance", { imp: 1 }, miss(1))).toEqual([1, 1, 0]);
    expect(left("distance", { imp: 2 }, miss(2))).toEqual([0, 1, 0]);
    expect(left("lure", { imp: 1, hound: 1 }, miss(2))).toEqual([1, 1, 1]);
  });

  it("al flanquear, los primeros ataques caen sobre la tropa más escasa y no valen escudos", () => {
    const foe = { imp: 1, colossus: 2 };
    const flank = play("speed", { hound: 1 }, ["attack"], foe, ["miss", "guard", "guard"]);
    expect(flank.defense.losses).toEqual(army({ imp: 1 }));
    const pincer = play("speed", { hound: 2 }, ["support", "attack"], foe, miss(3));
    expect(pincer.attack.attack).toBe(2);
    expect(pincer.defense.losses).toEqual(army({ imp: 1, colossus: 1 }));
  });

  it("las que repiten apoyos no piden superioridad, solo que no las venzan", () => {
    const supports = (defense: TacticId) => {
      const holder = { rng: 3 };
      const forces = { attack: force({ hound: 1, imp: 1 }), defense: force({ colossus: 1 }) };
      let count = 0;
      for (let i = 0; i < 4000; i++) {
        const { dice } = playRound(holder, forces, { attack: "barrage", defense }).attack;
        if (dice.some((die) => die.unit === "hound" && die.face === "support")) count++;
      }
      return count / 4000;
    };
    // El 5 de la ligera da apoyo y defensa a la vez: ese dado se queda, y el 4 se repite.
    const light = (defense: TacticId) => {
      const holder = { rng: 3 };
      const forces = { attack: force({ colossus: 1, imp: 1 }), defense: force({ colossus: 1 }) };
      const faces = { both: 0, either: 0 };
      for (let i = 0; i < 4000; i++) {
        const { dice } = playRound(holder, forces, { attack: "barrage", defense }).attack;
        for (const { unit, face } of dice)
          if (unit === "imp" && (face === "both" || face === "either")) faces[face]++;
      }
      return faces;
    };
    const [again, plain] = [light("clash"), light("line")];
    expect(again.both).toBeGreaterThan(plain.both);
    expect(again.either).toBeLessThan(plain.either / 3);
    expect(supports("line")).toBeCloseTo(1 / 6, 1);
    expect(supports("clash")).toBeLessThan(0.06);
  });
});

describe("un guardián", () => {
  const result = (fallen: number, lost: number) =>
    ({
      attack: { losses: army({ imp: lost }) },
      defense: { losses: army({ colossus: fallen }) },
    }) as BattleRound;
  it("se va si pierde todos los dados o si pierde más que tú", () => {
    expect(isRouted(result(3, 3), 3)).toBe(true);
    expect(isRouted(result(2, 1), 3)).toBe(true);
    expect(isRouted(result(1, 1), 3)).toBe(false);
    expect(isRouted(result(0, 0), 3)).toBe(false);
  });
});

describe("repartir tácticas", () => {
  it("una por tropa, entre 3 y 5, sin repetir y de las tropas que hay", () => {
    const holder = { rng: 1 };
    const seen = new Set<TacticId>();
    for (let i = 0; i < 600; i++) {
      const units = army({
        imp: Math.floor(nextRandom(holder) * 3),
        colossus: Math.floor(nextRandom(holder) * 2),
        hound: 1,
      });
      const hand = drawTactics(holder, units);
      const size = units.imp + units.colossus + units.hound;
      expect(hand).toHaveLength(Math.max(3, size));
      expect(new Set(hand).size).toBe(hand.length);
      for (const type of ["imp", "colossus", "hound"] as const)
        expect(hand.some((id) => TACTICS[id].deck === type)).toBe(units[type] > 0);
      for (const id of hand) seen.add(id);
    }
    expect(drawTactics(holder, army({ imp: 5 }))).toHaveLength(5);
    expect(seen.size).toBe(TACTIC_IDS.length);
  });
});
