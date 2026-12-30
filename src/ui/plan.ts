import { clashAt, forecast, PRECISE } from "../ai/forecast.ts";
import {
  type Action,
  actionCost,
  CARDS,
  type CardId,
  cardTargets,
  type GameView,
  isDefended,
  marchTargets,
  type SpinRing,
  spinsOf,
  type Units,
  type WheelFace,
  whyNot,
} from "../engine/index.ts";

/** Lo que la persona está preparando antes de confirmar una acción. */
export type Intent =
  | { type: "none" }
  | { type: "attack"; action: Action & { type: "march" } }
  | { type: "spin"; card: CardId | null; ring: 1 | 2 | 3; steps: number }
  | { type: "ring"; card: CardId; ring: SpinRing }
  | { type: "bid"; face: WheelFace }
  | { type: "mission"; card: CardId }
  | { type: "pick"; card: CardId; first: number | null };

/** Pasos que giraría cada anillo con lo que se prepara, para enseñarlo antes de confirmar. */
export function previewOf(view: GameView, intent: Intent): Map<number, number> {
  if (intent.type === "ring") return new Map([[intent.ring, 0]]);
  if (intent.type === "bid") return new Map([[intent.face.ring, intent.face.spin]]);
  if (intent.type !== "spin") return new Map();
  const { card, ring, steps } = intent;
  return new Map<SpinRing, number>(card ? spinsOf(view, card, ring, steps) : [[ring, steps]]);
}

/**
 * Parte de las veces que se gana un ataque si los dos bandos eligen táctica al azar, o `null` si no
 * hay batalla o no se sabe a quién se ataca.
 */
export function oddsOf(view: GameView, to: number, units: Units): number | null {
  const target = view.sectors[to];
  if (!target.revealed || !isDefended(target, view.active)) return null;
  return forecast(clashAt(view, view.active, units, target), PRECISE).win;
}

/** Qué batalla se está jugando: el número que tendrá en la crónica cuando acabe. */
export const battleId = ({ events }: Pick<GameView, "events">) => (events.at(-1)?.id ?? 0) + 1;

export const percent = (value: number) => `${Math.round(value * 100)} %`;

/** El rótulo de un destino: la probabilidad de ganar, o nada si no hay batalla a la vista. */
export function oddsLabel(view: GameView, to: number, units: Units): string {
  const odds = oddsOf(view, to, units);
  return odds === null ? "" : percent(odds);
}

export function marchLabels(view: GameView, from: number, units: Units): Map<number, string> {
  const labels = new Map<number, string>();
  for (const to of marchTargets(view, from, units)) {
    labels.set(to, oddsLabel(view, to, units));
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
      labels.set(id, card === "rift" ? oddsLabel(view, id, view.sectors[first].units) : "");
    }
  }
  return labels;
}

/** Por qué la carta no se puede jugar ahora, o `null` si hay a qué apuntarla. */
export function cardProblem(view: GameView, card: CardId): string | null {
  const options = cardTargets(view, card).map((target): Action => ({ type: "card", card, target }));
  if (options.some((action) => whyNot(view, action) === null)) return null;
  return view.actionsLeft < actionCost(view, options[0])
    ? "No te quedan acciones."
    : "Ahora no hay a qué apuntar.";
}
