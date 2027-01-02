import {
  type GameView,
  RING_SIZES,
  type Ring,
  type Sector,
  UNIT_TYPES,
  type UnitType,
} from "../engine/index.ts";

/** Un punto del dibujo del tablero, con el Trono en el centro. */
export type Point = readonly [x: number, y: number];

/** Radios interior y exterior de cada anillo, en unidades del dibujo. */
export const RADII: Record<Ring, [number, number]> = {
  0: [0, 104],
  1: [110, 222],
  2: [228, 352],
  3: [358, 490],
};

export const point = (radius: number, degrees: number): Point => {
  const angle = (degrees * Math.PI) / 180;
  return [radius * Math.sin(angle), -radius * Math.cos(angle)];
};

/** Ángulos de un sector sin girar. La primera ciudadela queda centrada arriba. */
export function arcOf(sector: Sector): [number, number] {
  const width = 360 / RING_SIZES[sector.ring];
  const start = sector.index * width - 22.5;
  return [start, start + width];
}

/** Lo que encoge el contenido de un sector de anillo para no tocar los bordes. */
export const SHRINK = 0.92;

/**
 * Dónde queda el contenido de un sector con su anillo girado `steps` pasos. A los lados del tablero
 * la cuña es alta y estrecha (`tall`); `low` es la mitad de abajo.
 */
export function placeOf(sector: Sector, steps: number) {
  const { ring } = sector;
  if (ring === 0) return { center: [0, 0] as Point, sine: 0, tall: false, low: false };
  const [start, end] = arcOf(sector);
  const degrees = (start + end) / 2 + steps * 45;
  const [inner, outer] = RADII[ring];
  const center = point((inner + outer) / 2 - 8, degrees);
  const radians = (degrees * Math.PI) / 180;
  const sine = Math.sin(radians);
  return { center, sine, tall: Math.abs(sine) > 0.85, low: Math.cos(radians) < -0.3 };
}

/** Dónde va una ficha respecto al centro de su sector, entre las de los tipos que hay en él. */
export function tokenPlace(types: UnitType[], type: UnitType, tall: boolean, low: boolean): Point {
  const along = (types.indexOf(type) - (types.length - 1) / 2) * (types.length < 3 ? 68 : 58);
  return tall ? [-30, along] : [along, low ? 26 : -26];
}

/** Dónde se ve en el tablero la ficha de una tropa, esté en el sector o vaya a estar. */
export function spotOf(view: GameView, id: number, type: UnitType): Point {
  const sector = view.sectors[id];
  const { center, tall, low } = placeOf(sector, view.rotation[sector.ring]);
  const types = UNIT_TYPES.filter((each) => each === type || sector.units[each] > 0);
  const [x, y] = tokenPlace(types, type, tall, low);
  const scale = sector.ring === 0 ? 1 : SHRINK;
  return [center[0] + x * scale, center[1] + y * scale];
}

/** Dónde esperan las tropas que atacan un sector: en el lado por el que llegan. */
export function siegeOf(
  view: GameView,
  from: number,
  to: number,
  types: UnitType[],
  type: UnitType,
): Point {
  const [[ax, ay], [bx, by]] = [from, to].map(
    (id) => placeOf(view.sectors[id], view.rotation[view.sectors[id].ring]).center,
  );
  const reach = 80 / Math.hypot(ax - bx, ay - by);
  const along = (types.indexOf(type) - (types.length - 1) / 2) * 58;
  return [bx + (ax - bx) * reach + along, by + (ay - by) * reach];
}
