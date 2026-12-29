import { CARDS, UNIT_TYPES, UNITS } from "./data.ts";
import type { CardId, PublicState, Sector, SpinRing, Units, UnitType } from "./types.ts";

/** Casillas de 45° en las que se divide cada anillo. */
export const SLOTS = 8;
export const RING_SIZES = [1, 4, 8, 8] as const;

/** Lo que decide qué sectores son vecinos. */
export type Board = Pick<PublicState, "sectors" | "rotation" | "effects">;

const mod = (value: number, size: number) => ((value % size) + size) % size;

/** Casillas de 45° que ocupa ahora un sector, ya aplicado el giro de su anillo. */
export function slotsOf(board: Board, sector: Sector): number[] {
  if (sector.ring === 0) return [0, 1, 2, 3, 4, 5, 6, 7];
  const width = SLOTS / RING_SIZES[sector.ring];
  const start = sector.index * width + board.rotation[sector.ring];
  return Array.from({ length: width }, (_, i) => mod(start + i, SLOTS));
}

/** Si dos sectores son vecinos, contando los Puentes y las Cadenas en curso. */
export function areAdjacent(board: Board, a: Sector, b: Sector): boolean {
  if (a.id === b.id) return false;
  let bridged = false;
  // Con un bucle, como abajo: casi siempre está vacío y se llama muchísimo.
  for (const effect of board.effects) {
    if (effect.card !== "chain" && effect.card !== "bridge") continue;
    if (!effect.sectors.includes(a.id) || !effect.sectors.includes(b.id)) continue;
    if (effect.card === "chain") return false;
    bridged = true;
  }
  return bridged || touch(board, a, b);
}

/** Si dos sectores se tocan en el tablero. */
function touch(board: Board, a: Sector, b: Sector): boolean {
  if (a.ring === b.ring) {
    const size = RING_SIZES[a.ring];
    const gap = mod(a.index - b.index, size);
    return gap === 1 || gap === size - 1;
  }
  if (Math.abs(a.ring - b.ring) !== 1) return false;
  const [inner, outer] = a.ring < b.ring ? [a, b] : [b, a];
  if (inner.ring === 0) return true;
  // Los anillos medio y exterior miden una casilla por sector; el interior, dos.
  const innerWidth = SLOTS / RING_SIZES[inner.ring];
  const innerStart = inner.index * innerWidth + board.rotation[inner.ring];
  const outerStart = outer.index + board.rotation[outer.ring];
  return mod(outerStart - innerStart, SLOTS) < innerWidth;
}

export const neighbors = (board: Board, sector: Sector): Sector[] =>
  board.sectors.filter((other) => areAdjacent(board, sector, other));

/** Si un anillo está sujeto por un Ancla. */
export const isAnchored = (board: Pick<Board, "effects">, ring: SpinRing) =>
  board.effects.some((effect) => effect.card === "anchor" && effect.ring === ring);

/** Si el Eclipse de un rival deja sin almas un pozo. */
export const isEclipsed = (board: Pick<Board, "effects">, sector: Sector) =>
  sector.terrain === "souls" &&
  board.effects.some(
    (effect) =>
      effect.card === "eclipse" && effect.ring === sector.ring && effect.player !== sector.owner,
  );

/** Si la rueda encontrará anclado su anillo al acabar la ronda. Caduca lo que se jugó en la anterior. */
export const isWheelHeld = ({
  effects,
  wheel,
  active,
}: Pick<PublicState, "effects" | "wheel" | "active">) =>
  effects.some(
    (effect) => effect.card === "anchor" && effect.ring === wheel.ring && effect.player <= active,
  );

/** Lo que gira cada anillo con una carta de giro. */
export function spinsOf(
  board: Pick<Board, "effects">,
  card: CardId,
  ring: SpinRing,
  steps: number,
): [SpinRing, number][] {
  if (CARDS[card].aim !== "sense") return [[ring, steps]];
  const spins: [SpinRing, number][] = [
    [1, steps],
    [2, -steps],
    [3, steps],
  ];
  return spins.filter(([each]) => !isAnchored(board, each));
}

export const noUnits = (): Units => ({
  imp: 0,
  hound: 0,
  wraith: 0,
  reaver: 0,
  colossus: 0,
  champion: 0,
});
// Con bucles: la IA llama a esto cientos de miles de veces por partida.
function mapUnits(value: (type: UnitType) => number): Units {
  const units = noUnits();
  for (const type of UNIT_TYPES) units[type] = value(type);
  return units;
}
function sumUnits(value: (type: UnitType) => number): number {
  let sum = 0;
  for (const type of UNIT_TYPES) sum += value(type);
  return sum;
}
export const countUnits = (u: Units) =>
  u.imp + u.hound + u.wraith + u.reaver + u.colossus + u.champion;
export const damageOf = (units: Units) => sumUnits((type) => units[type] * UNITS[type].damage);
export const costOf = (units: Units) => sumUnits((type) => units[type] * UNITS[type].cost);
export const addUnits = (a: Units, b: Units) => mapUnits((type) => a[type] + b[type]);
export const subtractUnits = (a: Units, b: Units) => mapUnits((type) => a[type] - b[type]);
/** Si un ejército solo tiene tropas de estos tipos. */
export const onlyHas = (units: Units, ...types: UnitType[]) =>
  UNIT_TYPES.every((type) => units[type] === 0 || types.includes(type));

/** Las primeras `count` tropas, de la más débil a la más fuerte. */
export function weakest(units: Units, count: number): Units {
  const picked = noUnits();
  let left = count;
  for (const type of UNIT_TYPES) {
    picked[type] = Math.min(units[type], left);
    left -= picked[type];
  }
  return picked;
}

/** Todos los subconjuntos no vacíos de un ejército, con un tope de tropas. */
export function subsetsOf(units: Units, limit = Number.POSITIVE_INFINITY): Units[] {
  let result = [noUnits()];
  for (const type of UNIT_TYPES) {
    if (units[type] === 0) continue;
    result = result.flatMap((base) => {
      const room = Math.min(units[type], limit - countUnits(base));
      return Array.from({ length: room + 1 }, (_, count) => ({ ...base, [type]: count }));
    });
  }
  return result.filter((army) => countUnits(army) > 0);
}
