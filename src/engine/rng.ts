import type { Seed } from "./types.ts";

type Holder = { rng: Seed };

/**
 * Azar con semilla. El estado del generador viaja en la partida. Con un número usa mulberry32; con
 * cuatro, sfc32, que tiene demasiados estados para probarlos todos.
 */
export function nextRandom(holder: Holder): number {
  if (typeof holder.rng !== "number") {
    const [a, b, c, d] = holder.rng;
    const t = (a + b + d) >>> 0;
    holder.rng = [
      (b ^ (b >>> 9)) >>> 0,
      (c + (c << 3)) >>> 0,
      (((c << 21) | (c >>> 11)) + t) >>> 0,
      (d + 1) >>> 0,
    ];
    return t / 4294967296;
  }
  holder.rng = (holder.rng + 0x6d2b79f5) >>> 0;
  let t = holder.rng;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

export const rollDie = (holder: Holder) => 1 + Math.floor(nextRandom(holder) * 6);

export function shuffle<T>(holder: Holder, items: readonly T[]): T[] {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(nextRandom(holder) * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}
