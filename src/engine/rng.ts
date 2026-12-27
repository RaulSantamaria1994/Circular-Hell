/** Azar con semilla (mulberry32). El estado del generador viaja en la partida. */
export function nextRandom(holder: { rng: number }): number {
  holder.rng = (holder.rng + 0x6d2b79f5) >>> 0;
  let t = holder.rng;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

export const rollDie = (holder: { rng: number }) => 1 + Math.floor(nextRandom(holder) * 6);

export function shuffle<T>(holder: { rng: number }, items: readonly T[]): T[] {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(nextRandom(holder) * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}
