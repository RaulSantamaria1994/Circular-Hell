import { useEffect, useState } from "react";
import {
  countUnits,
  type GameEvent,
  type GameView,
  harvestOf,
  type PlayerId,
  subtractUnits,
  UNIT_TYPES,
  type Units,
  type UnitType,
} from "../engine/index.ts";
import { type Point, placeOf, siegeOf, spotOf } from "./boardLayout.ts";

/** Lo que tarda una ficha en llegar, en milisegundos. El aviso de batalla espera lo mismo. */
export const FLIGHT = 450;
/** Lo que tarda un sector en darse la vuelta, como en la hoja de estilos. */
const FLIP = 260;
/** Con esto ha acabado todo lo que puede mover una acción. */
const SHOW_TIME = 1800;

/** Una ficha en movimiento. */
export interface Moving {
  player: PlayerId | null;
  /** Sin tipo, es un guardián. */
  unit: UnitType | null;
  count: number;
  from: Point;
  /** Sin destino, cae y se retira. */
  to: Point | null;
  /** Cuándo empieza a moverse, desde que pasa la acción. */
  at: number;
}

/** Lo que se mueve en el tablero con una acción. El tablero ya está como queda: esto va encima. */
export interface Show {
  /** El último suceso que enseña. */
  id: number;
  moving: Moving[];
  /** Tipos de tropa que llegan a un sector donde no había, y cuándo: la ficha de allí espera. */
  landing: Map<number, { types: UnitType[]; at: number }>;
  /** Las tropas van a una batalla que sigue en curso: las que esperan en el borde, también. */
  siege: boolean;
  /** Sectores que se dan la vuelta, que cambian de dueño y donde se construye, y cuándo. */
  flipped: Map<number, number>;
  taken: Map<number, number>;
  built: Map<number, number>;
  /** De dónde sale la cosecha de quien mira. */
  loot: { sector: number; resource: "souls" | "brimstone" }[];
}

const typesOf = (units: Units) => UNIT_TYPES.filter((type) => units[type] > 0);

/** El sector del que salió el último ataque de este jugador a otro. */
const originOf = (events: GameEvent[], player: PlayerId | null, to: number) =>
  events.findLast(
    (event): event is Extract<GameEvent, { type: "march" }> =>
      event.type === "march" && event.player === player && event.to === to,
  )?.from;

/** De qué sectores sale la cosecha de un jugador. Lo que dan sus poderes no sale de ninguno. */
function lootOf(view: GameView, id: PlayerId): Show["loot"] {
  const always = harvestOf({ ...view, sectors: [] }, id);
  return view.sectors.flatMap((sector) => {
    const gain = harvestOf({ ...view, sectors: [sector] }, id);
    return (["souls", "brimstone"] as const)
      .filter((resource) => gain[resource] > always[resource])
      .map((resource) => ({ sector: sector.id, resource }));
  });
}

/** Qué hay que mover para contar estos sucesos, con la vista de después. */
export function showOf(view: GameView, fresh: GameEvent[]): Show {
  const show: Show = {
    id: fresh.at(-1)?.id ?? 0,
    moving: [],
    landing: new Map(),
    siege: false,
    flipped: new Map(),
    taken: new Map(),
    built: new Map(),
    loot: [],
  };
  let at = 0;
  /** La última marcha acaba en batalla. */
  let fought = false;
  const move = (
    units: Units,
    player: PlayerId | null,
    from: (type: UnitType) => Point,
    to: ((type: UnitType) => Point) | null,
  ) => {
    for (const unit of typesOf(units))
      show.moving.push({
        player,
        unit,
        count: units[unit],
        from: from(unit),
        to: to?.(unit) ?? null,
        at,
      });
  };
  /** Las tropas llegan a su sector. Si ya había de ese tipo, la ficha que hay se queda a la vista. */
  const land = (units: Units, sector: number) => {
    const types = typesOf(units).filter((type) => view.sectors[sector].units[type] <= units[type]);
    show.landing.set(sector, { types, at: at + FLIGHT });
  };
  const inSector = (sector: number) => (type: UnitType) => spotOf(view, sector, type);

  for (const event of fresh)
    switch (event.type) {
      case "march": {
        const { player, from, to, units } = event;
        show.siege = view.battle?.to === to;
        fought =
          show.siege ||
          fresh.some((next) => next.type === "battle" && next.id > event.id && next.sector === to);
        at = 0;
        const types = typesOf(units);
        move(
          units,
          player,
          inSector(from),
          fought ? (type) => siegeOf(view, from, to, types, type) : inSector(to),
        );
        if (!fought) land(units, to);
        at += FLIGHT;
        break;
      }
      case "reveal":
        // Con batalla, el sector ya está descubierto al llegar las tropas: después lo tapa su aviso.
        show.flipped.set(event.sector, fought ? at - FLIP : at);
        break;
      case "battle": {
        const { sector, attack, defense, guards, attackerWins } = event;
        const from = originOf(view.events, attack.player, sector);
        if (from === undefined) break;
        const types = typesOf(attack.units);
        const siege = (type: UnitType) => siegeOf(view, from, sector, types, type);
        const alive = subtractUnits(attack.units, attack.losses);
        move(attack.losses, attack.player, siege, null);
        if (guards === 0) move(defense.losses, defense.player, inSector(sector), null);
        else if (attackerWins && defense.player === null) {
          const { ring } = view.sectors[sector];
          const { center } = placeOf(view.sectors[sector], view.rotation[ring]);
          show.moving.push({ player: null, unit: null, count: 1, from: center, to: null, at });
        }
        const home = attackerWins ? sector : from;
        move(alive, attack.player, siege, inSector(home));
        land(alive, home);
        if (countUnits(alive) > 0) at += FLIGHT;
        break;
      }
      case "capture":
        show.taken.set(event.sector, at);
        break;
      case "recruit": {
        const { player, sector, units } = event;
        const above = (type: UnitType): Point => {
          const [x, y] = spotOf(view, sector, type);
          return [x, y - 110];
        };
        at = 0;
        move(units, player, above, inSector(sector));
        land(units, sector);
        break;
      }
      case "build":
        show.built.set(event.sector, 0);
        break;
      case "harvest":
        if (event.player === view.viewer) show.loot = lootOf(view, event.player);
        break;
    }
  return show;
}

/**
 * Lo que se está moviendo ahora. En pausa, con el tablero tapado, se guarda para después. Lo que ya
 * había al abrir la partida no se cuenta. Nada de esto retrasa el juego.
 */
export function useShows(view: GameView, paused: boolean): Show[] {
  const last = view.events.at(-1)?.id ?? 0;
  const [{ seen, shows }, setShown] = useState({ seen: last, shows: [] as Show[] });
  if (!paused && last !== seen) {
    const fresh = view.events.filter((event) => event.id > seen);
    // Con la IA rápida, una acción llega antes de que acabe la anterior. Lo deshecho deja de moverse.
    const kept = fresh.some(({ type }) => type === "undo") ? [] : shows;
    setShown({ seen: last, shows: [...kept, showOf(view, fresh)].slice(-4) });
  }
  useEffect(() => {
    if (shows.length === 0) return;
    const timer = setTimeout(() => setShown((now) => ({ ...now, shows: [] })), SHOW_TIME);
    return () => clearTimeout(timer);
  }, [shows]);
  return shows;
}
