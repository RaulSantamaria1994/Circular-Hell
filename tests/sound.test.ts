import { describe, expect, it } from "vitest";
import type { GameEvent } from "../src/engine/index.ts";
import { type Cue, cuesOf, lengthOf, play, SCORES, setSound, soundOn } from "../src/ui/sound.ts";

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
    for (const type of ["march", "recruit", "build", "research", "card", "claim", "turn"])
      expect(cues({ type, player: 0 })).toEqual([type]);
    for (const type of ["march", "recruit", "build", "research", "card", "turn", "burn"])
      expect(cues({ type, player: 1 })).toEqual([]);
    expect(cues({ type: "claim", player: 1 })).toEqual(["claimFar"]);
  });

  it("una batalla suena según cómo le va a la persona, ataque o defienda", () => {
    expect(cues(battle(0, 1, true))).toEqual(["battleWon"]);
    expect(cues(battle(0, null, false))).toEqual(["battleLost"]);
    expect(cues(battle(2, 0, true))).toEqual(["battleLost"]);
    expect(cues(battle(2, 0, false))).toEqual(["battleWon"]);
    expect(cues(battle(1, 2, true))).toEqual(["battleFar"]);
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
  it("ninguno pasa de dos segundos y medio", () => {
    for (const cue of Object.keys(SCORES) as Cue[]) expect(lengthOf(cue)).toBeLessThanOrEqual(2.5);
  });

  it("solo vibra lo que le pasa a la persona", () => {
    const buzzing = (Object.keys(SCORES) as Cue[]).filter((cue) => SCORES[cue].buzz);
    expect(buzzing).toEqual(["claim", "battleWon", "battleLost", "turn", "victory", "defeat"]);
  });

  it("sin audio, vibración ni almacenamiento no falla", () => {
    setSound(false);
    expect(soundOn()).toBe(false);
    play(["turn"]);
    setSound(true);
    expect(soundOn()).toBe(true);
  });
});
