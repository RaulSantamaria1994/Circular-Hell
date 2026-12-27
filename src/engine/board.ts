import { UNIT_TYPES, UNITS } from "./data.ts";
import type { PublicState, Sector, Units } from "./types.ts";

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

export const noUnits = (): Units => ({ imp: 0, hound: 0, colossus: 0 });
export const countUnits = (units: Units) => units.imp + units.hound + units.colossus;
export const damageOf = (units: Units) =>
  UNIT_TYPES.reduce((sum, type) => sum + units[type] * UNITS[type].damage, 0);
export const costOf = (units: Units) =>
  UNIT_TYPES.reduce((sum, type) => sum + units[type] * UNITS[type].cost, 0);
export const addUnits = (a: Units, b: Units): Units => ({
  imp: a.imp + b.imp,
  hound: a.hound + b.hound,
  colossus: a.colossus + b.colossus,
});
export const subtractUnits = (a: Units, b: Units): Units => ({
  imp: a.imp - b.imp,
  hound: a.hound - b.hound,
  colossus: a.colossus - b.colossus,
});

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

/** Todos los subconjuntos no vacíos de un ejército. */
export function subsetsOf(units: Units, limit = Number.POSITIVE_INFINITY): Units[] {
  const result: Units[] = [];
  for (let imp = 0; imp <= units.imp; imp++)
    for (let hound = 0; hound <= units.hound; hound++)
      for (let colossus = 0; colossus <= units.colossus; colossus++) {
        const total = imp + hound + colossus;
        if (total > 0 && total <= limit) result.push({ imp, hound, colossus });
      }
  return result;
}
