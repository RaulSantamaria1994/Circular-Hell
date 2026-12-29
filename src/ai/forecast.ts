// Cómo suele acabar una batalla. La fórmula sería enorme: se juega muchas veces y se hace la media.
import {
  countUnits,
  drawTactics,
  type Force,
  forceOf,
  type GameView,
  guardsOf,
  isRouted,
  nextRandom,
  noUnits,
  type PlayerId,
  playRound,
  RULES,
  type Sector,
  type Seed,
  type Side,
  subtractUnits,
  type TacticId,
  UNIT_TYPES,
  type Units,
} from "../engine/index.ts";

export interface Forecast {
  /** Parte de las veces que gana quien ataca. */
  win: number;
  /** Tropas que pierde cada bando de media. */
  lost: Record<Side, number>;
}

/** Una batalla por jugar, entera o a medias. */
export interface Clash {
  forces: Record<Side, Force>;
  /** Defensas de los edificios a partir de la siguiente ronda. */
  laterWalls: number;
  /** Dados de un guardián o un Bastión vacío, o 0. */
  guards: number;
  rounds: number;
}

/** Batallas que se juegan para cada pronóstico: pocas para la IA, que hace miles; más para la pantalla. */
const QUICK = 40;
export const PRECISE = 600;

/** Guardián que se espera en un sector oculto de cada anillo. */
export const HIDDEN_GUARDIAN = [0, 4, 2, 0] as const;

const MEMORY = 50_000;
const memory = new Map<string, Forecast>();

/** Convierte un texto en semilla: el mismo caso da siempre el mismo pronóstico. */
export function seedOf(text: string): number {
  let hash = 7;
  for (let i = 0; i < text.length; i++) hash = (Math.imul(hash, 31) + text.charCodeAt(i)) >>> 0;
  return hash;
}

const keyOf = ({ forces, laterWalls, guards, rounds }: Clash, runs: number) =>
  [forces.attack, forces.defense]
    .map(({ units, elite, rerolls, walls }) => [
      UNIT_TYPES.map((type) => `${units[type]}${elite.includes(type) ? "+" : ""}`),
      rerolls,
      walls,
    ])
    .concat([[laterWalls, guards, rounds, runs]])
    .join("|");

export function forecast(clash: Clash, runs = QUICK): Forecast {
  const { forces, guards } = clash;
  const start = {
    attack: countUnits(forces.attack.units),
    defense: countUnits(forces.defense.units),
  };
  if (start.attack === 0) return { win: 0, lost: { attack: 0, defense: 0 } };
  if (start.defense === 0) return { win: 1, lost: { attack: 0, defense: 0 } };
  const key = keyOf(clash, runs);
  const known = memory.get(key);
  if (known) return known;

  const holder = { rng: seedOf(key) as Seed };
  let wins = 0;
  const lost = { attack: 0, defense: 0 };
  for (let run = 0; run < runs; run++) {
    const attack = { ...forces.attack };
    const defense = { ...forces.defense };
    const hands = {
      attack: drawTactics(holder, attack.units),
      defense: drawTactics(holder, defense.units),
    };
    // Las tácticas salen al azar: las manos ya están barajadas por mazos, así que se elige una.
    const pick = (hand: TacticId[]) =>
      hand.splice(Math.floor(nextRandom(holder) * hand.length), 1)[0];
    let won = false;
    for (let round = 0; round < clash.rounds; round++) {
      const tactics = { attack: pick(hands.attack), defense: pick(hands.defense) };
      const result = playRound(holder, { attack, defense }, tactics);
      attack.units = subtractUnits(attack.units, result.attack.losses);
      defense.units = subtractUnits(defense.units, result.defense.losses);
      defense.walls = clash.laterWalls;
      const alive = countUnits(attack.units) > 0;
      won = alive && (guards > 0 ? isRouted(result, guards) : countUnits(defense.units) === 0);
      if (won || !alive || countUnits(defense.units) === 0) break;
    }
    if (won) wins++;
    lost.attack += start.attack - countUnits(attack.units);
    lost.defense += start.defense - countUnits(defense.units);
  }
  const result = {
    win: wins / runs,
    lost: { attack: lost.attack / runs, defense: guards > 0 ? 0 : lost.defense / runs },
  };
  if (memory.size >= MEMORY) memory.clear();
  memory.set(key, result);
  return result;
}

/** La batalla que habría si estas tropas entran en un sector defendido u oculto. */
export function clashAt(
  view: GameView,
  attacker: PlayerId,
  units: Units,
  target: Sector,
  played = 0,
): Clash {
  const attack = forceOf(view, "attack", attacker, units, target, played);
  const guards = target.revealed ? guardsOf(target) : HIDDEN_GUARDIAN[target.ring];
  const side = (round: number): Force =>
    target.revealed
      ? forceOf(view, "defense", target.owner, target.units, target, round)
      : { units: { ...noUnits(), colossus: guards }, elite: [], rerolls: 0, walls: 0 };
  return {
    forces: { attack, defense: side(played) },
    laterWalls: side(played + 1).walls,
    guards,
    rounds: guards > 0 ? 1 : RULES.battleRounds - played,
  };
}
