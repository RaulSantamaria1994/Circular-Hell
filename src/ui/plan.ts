import {
  type Action,
  baseStrength,
  battleOdds,
  CARDS,
  type CardId,
  type GameView,
  isDefended,
  marchTargets,
  type SpinRing,
  spinsOf,
  type Units,
  whyNot,
} from "../engine/index.ts";

/** Las pestañas que se ven sin ningún sector elegido. */
export type Tab = "missions" | "hand" | "research";

/** Lo que la persona está preparando antes de confirmar una acción. */
export type Intent =
  | { type: "none" }
  | { type: "attack"; action: Action & { type: "march" } }
  | { type: "spin"; card: CardId | null; ring: 1 | 2 | 3; steps: number }
  | { type: "pick"; card: CardId; first: number | null };

export interface Clash {
  attack: number;
  defense: number;
  win: number;
  pyrrhic: number;
}

/** Pasos que giraría cada anillo con lo que se prepara, para enseñarlo antes de confirmar. */
export function previewOf(intent: Intent): Map<number, number> {
  if (intent.type !== "spin") return new Map();
  const { card, ring, steps } = intent;
  return new Map<SpinRing, number>(card ? spinsOf(card, ring, steps) : [[ring, steps]]);
}

/** Fuerzas y probabilidad de un ataque, o `null` si no hay batalla o no se sabe a quién se ataca. */
export function clashOf(view: GameView, to: number, units: Units): Clash | null {
  const target = view.sectors[to];
  if (!target.revealed || !isDefended(target, view.active)) return null;
  const attack = baseStrength(view, "attack", view.active, units, target);
  const defense = baseStrength(view, "defense", target.owner, target.units, target);
  return { attack, defense, ...battleOdds(attack, defense) };
}

export const percent = (value: number) => `${Math.round(value * 100)} %`;

export function marchLabels(view: GameView, from: number, units: Units): Map<number, string> {
  const labels = new Map<number, string>();
  for (const to of marchTargets(view, from, units)) {
    const clash = clashOf(view, to, units);
    labels.set(to, clash ? percent(clash.win) : "");
  }
  return labels;
}

/** Sectores válidos para el siguiente toque de una carta que se apunta en el tablero. */
export function cardLabels(
  view: GameView,
  card: CardId,
  first: number | null,
): Map<number, string> {
  const labels = new Map<number, string>();
  const allowed = (target: { sector: number; sector2?: number }) =>
    whyNot(view, { type: "card", card, target }) === null;
  for (const { id } of view.sectors) {
    if (CARDS[card].aim === "sector") {
      if (allowed({ sector: id })) labels.set(id, "");
    } else if (first === null) {
      if (view.sectors.some((other) => allowed({ sector: id, sector2: other.id })))
        labels.set(id, "");
    } else if (allowed({ sector: first, sector2: id })) {
      const clash = card === "rift" ? clashOf(view, id, view.sectors[first].units) : null;
      labels.set(id, clash ? percent(clash.win) : "");
    }
  }
  return labels;
}

/** Si la carta se puede jugar ahora, sin contar todavía a qué apunta. */
export function cardProblem(view: GameView, card: CardId): string | null {
  const { aim } = CARDS[card];
  if (aim === "spin" || aim === "sense")
    return whyNot(view, { type: "card", card, target: { ring: 1, steps: 1 } });
  if (aim === "sector" || aim === "pair") {
    const reason = whyNot(view, { type: "card", card });
    if (reason && !reason.startsWith("Elige")) return reason;
    return cardLabels(view, card, null).size > 0 ? null : "Ahora no hay a qué apuntarla.";
  }
  return whyNot(view, { type: "card", card });
}
