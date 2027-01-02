import { describe, expect, it } from "vitest";
import { type BattleRound, type GameEvent, noUnits } from "../src/engine/index.ts";
import {
  type BattleEvent,
  type Cue,
  cuesOf,
  hear,
  newsCues,
  reportCues,
  roundCues,
  SCORES,
  sideSeen,
} from "../src/ui/sound.ts";

const HUMANS = [true, false, false, false];
const cues = (...events: object[]) => cuesOf(events as GameEvent[], HUMANS);
const battle = (attacker: number, defender: number | null, attackerWins: boolean) => ({
  type: "battle",
  attack: { player: attacker },
  defense: { player: defender },
  attackerWins,
});

describe("qué suena", () => {
  it("suenan las acciones propias y no las de los rivales", () => {
    for (const type of ["march", "recruit", "build", "reveal", "power", "card", "claim", "turn"])
      expect(cues({ type, player: 0 })).toEqual([type]);
    for (const type of ["march", "recruit", "build", "reveal", "power", "card", "turn", "harvest"])
      expect(cues({ type, player: 1 })).toEqual([]);
    expect(cues({ type: "claim", player: 1 })).toEqual(["claimFar"]);
    expect(cues({ type: "buy", player: 0 })).toEqual(["card"]);
    expect(cues({ type: "turn", player: 0 }, { type: "harvest", player: 0 })).toEqual([
      "turn",
      "coins",
    ]);
  });

  it("si elegir pecado empieza el turno, las monedas no esperan también a la carta", () => {
    const [pick, turn, harvest] = ["pick", "turn", "harvest"].map((type) => ({ type, player: 0 }));
    expect(cues(pick)).toEqual(["card"]);
    expect(cues(pick, turn, harvest)).toEqual(["turn", "coins"]);
  });

  it("una batalla suena según cómo le va a la persona, ataque o defienda", () => {
    expect(cues(battle(0, 1, true))).toEqual(["battleWon"]);
    expect(cues(battle(0, null, false))).toEqual(["battleLost"]);
    expect(cues(battle(2, 0, true))).toEqual(["battleLost"]);
    expect(cues(battle(2, 0, false))).toEqual(["battleWon"]);
    expect(cues(battle(1, 2, true))).toEqual(["battleFar"]);
  });

  it("entre dos personas suena como le va a quien tiene el dispositivo", () => {
    const events = [battle(0, 1, true)] as object[] as GameEvent[];
    const humans = [true, true, false, false];
    expect(cuesOf(events, humans, 0)).toEqual(["battleWon"]);
    expect(cuesOf(events, humans, 1)).toEqual(["battleLost"]);
    expect(cuesOf(events, humans, null)).toEqual(["battleWon"]);
  });

  it("una ronda suena según quién cae y de quién es la superioridad", () => {
    const round = (superior: string | null, attack: number, defense: number) =>
      ({
        superior,
        attack: { losses: { ...noUnits(), imp: attack } },
        defense: { losses: { ...noUnits(), hound: defense } },
      }) as BattleRound;
    expect(roundCues(round("attack", 0, 2), "attack")).toEqual(["superior", "kill"]);
    expect(roundCues(round("attack", 0, 2), "defense")).toEqual(["fall"]);
    expect(roundCues(round(null, 1, 1), "attack")).toEqual(["kill", "fall"]);
    expect(roundCues(round("defense", 0, 0), "attack")).toEqual(["parry"]);
  });

  describe("una batalla acabada", () => {
    const round = (attack: number, defense: number) => ({
      superior: null,
      attack: { losses: { ...noUnits(), hound: attack } },
      defense: { losses: { ...noUnits(), hound: defense } },
    });
    const ended = (attacker: number, defender: number | null, attackerWins: boolean) =>
      ({
        ...battle(attacker, defender, attackerWins),
        rounds: [round(1, 0), round(0, 1)],
      }) as object as BattleEvent;

    it("no dice cómo ha ido hasta enseñar la última ronda", () => {
      const won = ended(0, 1, true);
      expect(newsCues([won], HUMANS, 0)).toEqual([]);
      expect(newsCues([ended(1, 2, true)], HUMANS, 0)).toEqual(["battleFar"]);
      expect(reportCues(won, "attack", 0)).toEqual(["fall"]);
      expect(reportCues(won, "attack", 1)).toEqual(["kill", "battleWon"]);
      expect(reportCues(ended(1, 0, true), "defense", 1)).toEqual(["fall", "battleLost"]);
    });

    it("si pierde la otra persona del dispositivo, no suena a victoria", () => {
      const two = [true, true, false, false];
      // Una IA le quita un Bastión vacío a la persona 1. Tras recargar no mira nadie, y va la IA.
      for (const viewer of [0, 1, 2, null] as const)
        expect(sideSeen(ended(2, 1, true), two, viewer)).toBe("defense");
      expect(sideSeen(ended(0, 1, true), two, 0)).toBe("attack");
      expect(sideSeen(ended(0, 1, true), two, 1)).toBe("defense");
      expect(sideSeen(ended(0, null, true), two, 0)).toBe("attack");
    });

    it("cada ronda suena una vez, aunque se vuelva a mirar", () => {
      const heard = new Set<string>();
      expect([hear(heard, 7, 0), hear(heard, 7, 1), hear(heard, 7, 0)]).toEqual([
        true,
        true,
        false,
      ]);
      expect(hear(heard, 8, 0)).toBe(true);
    });
  });

  it("los giros de un rival suenan más bajo que los propios y los de la rueda", () => {
    expect(cues({ type: "rotate", player: null }, { type: "turn", player: 0 })).toEqual([
      "spin",
      "turn",
    ]);
    expect(cues({ type: "rotate", player: 0 })).toEqual(["spin"]);
    expect(cues({ type: "rotate", player: 3 })).toEqual(["spinFar"]);
  });

  it("no repite sonidos, y el final calla lo demás", () => {
    expect(cues({ type: "rotate", player: 0 }, { type: "rotate", player: 0 })).toEqual(["spin"]);
    expect(cues({ type: "march", player: 0 }, battle(0, 1, true))).toEqual(["battleWon"]);
    expect(cues({ type: "claim", player: 0 }, { type: "over", winner: 0 })).toEqual(["victory"]);
    expect(cues({ type: "claim", player: 1 }, { type: "over", winner: 1 })).toEqual(["defeat"]);
  });
});

describe("los sonidos", () => {
  it("lo siguiente no espera más de tres segundos", () => {
    for (const { length } of Object.values(SCORES)) expect(length).toBeLessThan(3);
  });

  it("solo vibra lo que le pasa a la persona", () => {
    const buzzing = (Object.keys(SCORES) as Cue[]).filter((cue) => SCORES[cue].buzz);
    expect(buzzing.toSorted()).toEqual(
      [
        "claim",
        "attacked",
        "hurry",
        "shake",
        "fall",
        "battleWon",
        "battleLost",
        "turn",
        "victory",
        "defeat",
      ].toSorted(),
    );
  });
});
