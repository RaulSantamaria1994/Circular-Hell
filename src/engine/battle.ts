// Una ronda de batalla: dos ejércitos, dos tácticas y los dados. No sabe nada del tablero.
import { addUnits, countUnits, noUnits } from "./board.ts";
import { UNIT_TYPES } from "./data.ts";
import { rollDie } from "./rng.ts";
import { BEATS, faceOf, REROLLS, TACTICS, versionOf } from "./tactics.ts";
import type {
  BattleRound,
  Die,
  Face,
  RoundSide,
  Seed,
  Side,
  TacticId,
  Units,
  UnitType,
  VersionId,
} from "./types.ts";

/** Un bando en una ronda. */
export interface Force {
  units: Units;
  /** Tropas a las que el 3 les sale como ataque. */
  elite: UnitType[];
  /** Fallos que puede volver a tirar en cada ronda. */
  rerolls: number;
  /** Defensas que le dan los edificios en esta ronda. */
  walls: number;
}

export const otherSide = (side: Side): Side => (side === "attack" ? "defense" : "attack");

/** En qué orden se gastan las Forjas: primero, los dados con más ataques. */
const FORGE_ORDER: UnitType[] = ["colossus", "hound", "imp"];

function roll(holder: { rng: Seed }, { units, elite, rerolls }: Force, again: boolean): Die[] {
  const throwOne = (unit: UnitType): Die => ({
    unit,
    face: faceOf(unit, rollDie(holder), elite.includes(unit)),
  });
  const dice: Die[] = [];
  for (const unit of UNIT_TYPES) for (let i = 0; i < units[unit]; i++) dice.push(throwOne(unit));
  let left = rerolls;
  for (const unit of FORGE_ORDER)
    dice.forEach((die, i) => {
      if (left <= 0 || die.unit !== unit || die.face !== "miss") return;
      left--;
      dice[i] = throwOne(unit);
    });
  // El dado que da apoyo y defensa a la vez se conserva: vale más que casi cualquier otra cara.
  if (again)
    dice.forEach((die, i) => {
      if (die.face === "support" || die.face === "either") dice[i] = throwOne(die.unit);
    });
  return dice;
}

/** Lo que suma un bando con los dados que le quedan. */
interface Tally {
  attacks: Units;
  attack: number;
  guard: number;
  support: number;
}
/** `contested`: ninguna táctica vence a la otra, así que los apoyos deciden la superioridad. */
function count(dice: Die[], contested: boolean): Tally {
  const tally: Tally = { attacks: noUnits(), attack: 0, guard: 0, support: 0 };
  for (const { unit, face, lost } of dice) {
    if (lost) continue;
    if (face === "attack") {
      tally.attacks[unit]++;
      tally.attack++;
    }
    if (isGuard(face, contested)) tally.guard++;
    if (face === "support" || face === "both" || (face === "either" && contested)) tally.support++;
  }
  return tally;
}
const isGuard = (face: Face, contested: boolean) =>
  face === "guard" || face === "both" || (face === "either" && !contested);

/** Quita el dado que más vale, de una clase de tropa o de todas, y dice qué cara tenía. */
function drop(dice: Die[], contested: boolean, unit?: UnitType): "attack" | "guard" | null {
  const mine = dice.filter((die) => !die.lost && (!unit || die.unit === unit));
  const attack = mine.find((die) => die.face === "attack");
  const best = attack ?? mine.find((die) => isGuard(die.face, contested));
  if (!best) return null;
  best.lost = true;
  return attack ? "attack" : "guard";
}

interface Blow {
  attack: number;
  guard: number;
  order: UnitType[];
  /** Los ataques caen antes sobre la tropa más escasa, donde no valen defensas. */
  flank?: boolean;
  /** Cada baja cuesta el doble de ataques. */
  halved?: boolean;
  /** Cada Coloso cuesta dos ataques. */
  shields?: boolean;
}

/** Las tropas que mueren. */
function wound(target: Units, { attack, guard, order, flank, halved, shields }: Blow): Units {
  const losses = noUnits();
  let left = attack;
  if (flank) {
    const present = order.filter((unit) => target[unit] > 0);
    const rarest = present.reduce((best, unit) => (target[unit] < target[best] ? unit : best));
    losses[rarest] = Math.min(target[rarest], left);
    left -= losses[rarest];
  }
  left = Math.max(0, left - guard);
  if (halved) left = Math.floor(left / 2);
  let alive = countUnits(target) - countUnits(losses);
  for (let i = 0; alive > 0; i++) {
    const unit = order[i % order.length];
    if (losses[unit] === target[unit]) continue;
    left -= shields && unit === "colossus" ? 2 : 1;
    if (left < 0) break;
    losses[unit]++;
    alive--;
  }
  return losses;
}

/** Juega una ronda. No cambia los ejércitos: las bajas van en el resultado. */
export function playRound(
  holder: { rng: Seed },
  forces: Record<Side, Force>,
  tactics: Record<Side, TacticId>,
): BattleRound {
  const beats = (side: Side) =>
    BEATS[TACTICS[tactics[side]].stance] === TACTICS[tactics[otherSide(side)]].stance;
  const contested = !beats("attack") && !beats("defense");

  const start = (side: Side) => {
    const version = versionOf(tactics[side], forces[side].units);
    const beaten = beats(otherSide(side));
    const again = !beaten && version !== null && REROLLS.has(version.id);
    return { version, beaten, dice: roll(holder, forces[side], again) };
  };
  const sides = { attack: start("attack"), defense: start("defense") };
  const support = {
    attack: count(sides.attack.dice, contested).support,
    defense: count(sides.defense.dice, contested).support,
  };

  let superior: Side | null = null;
  if (beats("attack")) superior = "attack";
  else if (beats("defense")) superior = "defense";
  else if (support.attack !== support.defense)
    superior = support.attack > support.defense ? "attack" : "defense";

  const orderOf = (side: Side) => sides[side].version?.order ?? TACTICS[tactics[side]].order;
  const effect: VersionId | null = superior && (sides[superior].version?.id ?? null);

  // Primero, los dados que se pierden.
  let stolen: "attack" | "guard" | null = null;
  if (superior) {
    const rival = sides[otherSide(superior)].dice;
    if (effect === "guerrilla" || effect === "harass") drop(rival, contested);
    if (effect === "guerrilla") drop(rival, contested);
    if (effect === "feint") stolen = drop(rival, contested);
    if (effect === "first") {
      const foe = otherSide(superior);
      const early = wound(forces[foe].units, {
        attack: count(sides[superior].dice, contested).attacks.hound,
        guard: count(rival, contested).guard + forces[foe].walls,
        order: orderOf(superior),
      });
      for (const unit of UNIT_TYPES)
        for (let i = 0; i < early[unit]; i++) drop(rival, contested, unit);
    }
  }

  // Después, lo que suma cada bando.
  const totals = {
    attack: count(sides.attack.dice, contested),
    defense: count(sides.defense.dice, contested),
  };
  if (superior) {
    const mine = totals[superior];
    const rival = totals[otherSide(superior)];
    const { units } = forces[superior];
    const { attack, guard } = mine;
    if (stolen) mine[stolen]++;
    if (effect === "curtain") mine.guard += units.imp;
    if (effect === "cover") mine.guard += Math.ceil(units.imp / 2);
    if (effect === "armored" || effect === "unstoppable") mine.attack += guard;
    if (effect === "unstoppable") mine.guard += attack;
    if (effect === "anvil") mine.attack += Math.max(mine.attacks.colossus, mine.attacks.hound);
    if (effect === "pikes") mine.attack += rival.attack;
    if (effect === "stampede") mine.attack += units.hound;
    if (effect === "spearhead") mine.attack++;
    if (effect === "pincer") mine.attack += support[superior];
  }
  for (const side of ["attack", "defense"] as const) totals[side].guard += forces[side].walls;

  const finish = (side: Side): RoundSide => {
    const foe = otherSide(side);
    const { version, beaten, dice } = sides[side];
    return {
      tactic: tactics[side],
      version: version?.id ?? null,
      beaten,
      dice,
      attack: totals[side].attack,
      guard: totals[side].guard,
      support: support[side],
      losses: wound(forces[side].units, {
        attack: totals[foe].attack,
        guard: totals[side].guard,
        order: orderOf(foe),
        flank: superior === foe && (effect === "flank" || effect === "pincer"),
        halved: superior === side && effect === "together",
        shields: superior === side && effect === "shields",
      }),
    };
  };
  return { attack: finish("attack"), defense: finish("defense"), superior };
}

/** Si un guardián o un Bastión vacío abandona el sector tras su única ronda. */
export function isRouted({ attack, defense }: BattleRound, guards: number): boolean {
  const fallen = countUnits(defense.losses);
  return fallen === guards || fallen > countUnits(attack.losses);
}

/** Las bajas de un bando en toda la batalla. */
export const lossesOf = (rounds: BattleRound[], side: Side): Units =>
  rounds.reduce((sum, round) => addUnits(sum, round[side].losses), noUnits());
