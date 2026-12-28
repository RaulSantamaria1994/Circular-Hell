import { UNIT_TYPES, UNITS } from "./data.ts";
import type { PublicState, Sector, Units, UnitType } from "./types.ts";

/** Casillas de 45° en las que se divide cada anillo. */
export const SLOTS = 8;
export const RING_SIZES = [1, 4, 8, 8] as const;

type Board = Pick<PublicState, "sectors" | "rotation">;

const mod = (value: number, size: number) => ((value % size) + size) % size;

/** Casillas de 45° que ocupa ahora un sector, ya aplicado el giro de su anillo. */
export function slotsOf(board: Board, sector: Sector): number[] {
  if (sector.ring === 0) return [0, 1, 2, 3, 4, 5, 6, 7];
  const width = SLOTS / RING_SIZES[sector.ring];
  const start = sector.index * width + board.rotation[sector.ring];
  return Array.from({ length: width }, (_, i) => mod(start + i, SLOTS));
}

export function areAdjacent(board: Board, a: Sector, b: Sector): boolean {
  if (a.id === b.id) return false;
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
