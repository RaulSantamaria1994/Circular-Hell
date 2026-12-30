import type { Action, GameView } from "../engine/index.ts";

export const SKILLS = ["easy", "normal", "hard"] as const;
export type Skill = (typeof SKILLS)[number];

/** Parte de sus opciones que la IA pasa por alto en cada turno. Es lo único que cambia entre niveles. */
export const BLIND: Record<Skill, number> = { easy: 0.6, normal: 0.3, hard: 0 };

/** Lo que la IA ve o no ve de una vez: todas las formas de hacer lo mismo van juntas. */
function idea(action: Action): string {
  switch (action.type) {
    case "march":
      return `march ${action.to}`;
    case "recruit":
      return `recruit ${action.sector}`;
    case "bid":
      return `bid ${action.ring} ${action.spin}`;
    case "card":
      return `card ${action.card}`;
    default:
      return JSON.stringify(action);
  }
}

/** Número entre 0 y 1 que solo depende del texto: la IA no usa azar. */
function chance(text: string): number {
  let hash = 2166136261;
  for (let i = 0; i < text.length; i++) hash = Math.imul(hash ^ text.charCodeAt(i), 16777619);
  hash = Math.imul(hash ^ (hash >>> 15), 2246822507);
  hash = Math.imul(hash ^ (hash >>> 13), 3266489909);
  return ((hash ^ (hash >>> 16)) >>> 0) / 2 ** 32;
}

/**
 * Si la IA de este nivel no cae en una opción. No cambia de idea hasta que cambian el turno o las
 * misiones a la vista: al cumplir o cambiar una, vuelve a mirar.
 */
export function overlooks(view: GameView, action: Action, skill: Skill): boolean {
  if (BLIND[skill] === 0) return false;
  const { missions } = view.players[view.viewer];
  const turn = [view.round, view.active, view.viewer, ...missions, ...view.missions];
  return chance(`${turn} ${idea(action)}`) < BLIND[skill];
}
