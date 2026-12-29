// Las 15 tácticas y las caras de los dados. Los nombres y textos están en `ui/text.ts`.
import { UNIT_TYPES } from "./data.ts";
import { nextRandom, shuffle } from "./rng.ts";
import type { Face, Seed, Stance, TacticId, Units, UnitType, VersionId } from "./types.ts";

/** Lo que sale en cada dado, del 1 al 6. */
const DICE: Record<UnitType, Face[]> = {
  imp: ["miss", "miss", "miss", "either", "both", "attack"],
  colossus: ["miss", "miss", "miss", "guard", "attack", "attack"],
  hound: ["miss", "miss", "miss", "support", "attack", "attack"],
};
/** La cara de un dado. A una tropa mejorada, el 3 le sale como ataque. */
export const faceOf = (unit: UnitType, value: number, elite: boolean): Face =>
  elite && value === 3 ? "attack" : DICE[unit][value - 1];

/** A qué clase de táctica vence cada una. */
export const BEATS: Record<Stance, Stance> = {
  offense: "maneuver",
  maneuver: "defense",
  defense: "offense",
};

export interface TacticVersion {
  id: VersionId;
  /** Las tropas vivas que pide. */
  needs: Partial<Units>;
  /** En qué orden mueren las tropas del rival, si no es el de la táctica. */
  order?: UnitType[];
}
interface Tactic {
  /** El mazo: la tropa en la que se basa. */
  deck: UnitType;
  stance: Stance;
  /** Cómo mueren las tropas del rival, por vueltas: una de cada en este orden. */
  order: UnitType[];
  /** De la mejor a la peor. Sin tropas para ninguna, la táctica se improvisa y no hace efecto. */
  versions: TacticVersion[];
}

const PCL: UnitType[] = ["colossus", "hound", "imp"];
const LPC: UnitType[] = ["imp", "colossus", "hound"];
const PLC: UnitType[] = ["colossus", "imp", "hound"];
const CPL: UnitType[] = ["hound", "colossus", "imp"];
const CLP: UnitType[] = ["hound", "imp", "colossus"];
const LCP: UnitType[] = ["imp", "hound", "colossus"];

export const TACTICS: Record<TacticId, Tactic> = {
  barrage: {
    deck: "imp",
    stance: "offense",
    order: PCL,
    versions: [
      { id: "advance", needs: { imp: 1, colossus: 1 } },
      { id: "salvo", needs: { imp: 1, hound: 1 } },
    ],
  },
  volley: {
    deck: "imp",
    stance: "defense",
    order: LPC,
    versions: [
      { id: "curtain", needs: { imp: 2 } },
      { id: "cover", needs: { imp: 1 } },
    ],
  },
  screen: {
    deck: "imp",
    stance: "defense",
    order: LPC,
    versions: [
      { id: "together", needs: { imp: 1, colossus: 1 } },
      { id: "cover", needs: { imp: 1 } },
    ],
  },
  distance: {
    deck: "imp",
    stance: "maneuver",
    order: PLC,
    versions: [
      { id: "guerrilla", needs: { imp: 2 }, order: ["colossus", "colossus", "imp", "hound"] },
      { id: "harass", needs: { imp: 1 } },
    ],
  },
  lure: {
    deck: "imp",
    stance: "maneuver",
    order: PLC,
    versions: [
      { id: "feint", needs: { imp: 1, hound: 1 } },
      { id: "harass", needs: { imp: 1 } },
    ],
  },
  clash: {
    deck: "colossus",
    stance: "offense",
    order: PCL,
    versions: [
      { id: "unstoppable", needs: { colossus: 2 } },
      { id: "armored", needs: { colossus: 1 } },
    ],
  },
  hammer: {
    deck: "colossus",
    stance: "offense",
    order: PCL,
    versions: [
      { id: "anvil", needs: { colossus: 1, hound: 1 } },
      { id: "armored", needs: { colossus: 1 } },
    ],
  },
  line: {
    deck: "colossus",
    stance: "defense",
    order: CPL,
    versions: [
      { id: "pikes", needs: { colossus: 2 }, order: ["hound", "hound", "colossus", "imp"] },
      { id: "shields", needs: { colossus: 1 } },
    ],
  },
  ranks: {
    deck: "colossus",
    stance: "defense",
    order: CPL,
    versions: [
      { id: "together", needs: { colossus: 1, imp: 1 } },
      { id: "shields", needs: { colossus: 1 } },
    ],
  },
  column: {
    deck: "colossus",
    stance: "maneuver",
    order: CLP,
    versions: [
      { id: "bait", needs: { colossus: 1, imp: 1 } },
      { id: "detour", needs: { colossus: 1, hound: 1 } },
    ],
  },
  charge: {
    deck: "hound",
    stance: "offense",
    order: LCP,
    versions: [
      { id: "stampede", needs: { hound: 2 }, order: ["imp", "imp", "hound", "colossus"] },
      { id: "spearhead", needs: { hound: 1 } },
    ],
  },
  strike: {
    deck: "hound",
    stance: "offense",
    order: LCP,
    versions: [
      { id: "anvil", needs: { hound: 1, colossus: 1 } },
      { id: "first", needs: { hound: 1 } },
    ],
  },
  escort: {
    deck: "hound",
    stance: "defense",
    order: LPC,
    versions: [
      { id: "withdraw", needs: { hound: 1, imp: 1 } },
      { id: "fallback", needs: { hound: 1, colossus: 1 } },
    ],
  },
  speed: {
    deck: "hound",
    stance: "maneuver",
    order: CLP,
    versions: [
      { id: "pincer", needs: { hound: 2 } },
      { id: "flank", needs: { hound: 1 } },
    ],
  },
  dodge: {
    deck: "hound",
    stance: "maneuver",
    order: CLP,
    versions: [
      { id: "feint", needs: { hound: 1, imp: 1 } },
      { id: "flank", needs: { hound: 1 } },
    ],
  },
};
export const TACTIC_IDS = Object.keys(TACTICS) as TacticId[];

/** Las versiones que vuelven a tirar los dados de apoyo. No piden superioridad, solo no ser vencidas. */
export const REROLLS: ReadonlySet<VersionId> = new Set<VersionId>([
  "advance",
  "salvo",
  "bait",
  "detour",
  "withdraw",
  "fallback",
]);

/** La mejor versión de una táctica que permiten estas tropas, o `null` si hay que improvisar. */
export const versionOf = (tactic: TacticId, units: Units): TacticVersion | null =>
  TACTICS[tactic].versions.find(({ needs }) =>
    UNIT_TYPES.every((type) => units[type] >= (needs[type] ?? 0)),
  ) ?? null;

/** Cartas de táctica que da un ejército: una por tropa, dentro de estos límites. */
export const TACTICS_HAND = { min: 3, max: 5 } as const;

/** Los cinco nombres de cada mazo. */
const DECKS: Record<UnitType, TacticId[]> = { imp: [], colossus: [], hound: [] };
for (const id of TACTIC_IDS) DECKS[TACTICS[id].deck].push(id);

/**
 * Roba las tácticas de un ejército: una de cada tipo que lleva y el resto del más abundante, salvo
 * la quinta, que es del segundo. Si dos tropas son igual de abundantes, decide el azar.
 */
export function drawTactics(holder: { rng: Seed }, units: Units): TacticId[] {
  const [first, second = first, third = first] = shuffle(holder, UNIT_TYPES)
    .filter((type) => units[type] > 0)
    .sort((a, b) => units[b] - units[a]);
  const size = units.imp + units.colossus + units.hound;
  const from = [first, second, third, first, second];
  const hand: TacticId[] = [];
  for (let i = 0; i < Math.min(Math.max(size, TACTICS_HAND.min), TACTICS_HAND.max); i++) {
    const deck = DECKS[from[i]].filter((id) => !hand.includes(id));
    hand.push(deck[Math.floor(nextRandom(holder) * deck.length)]);
  }
  return hand;
}
