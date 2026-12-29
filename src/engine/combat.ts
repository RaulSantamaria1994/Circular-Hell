import type { Force } from "./battle.ts";
import { countUnits, noUnits } from "./board.ts";
import { ELITE_LEVEL, RULES, UNIT_TYPES, UNITS } from "./data.ts";
import type {
  BuildingId,
  Player,
  PlayerId,
  PublicState,
  Sector,
  Side,
  Units,
  UnitType,
} from "./types.ts";

export const buildingsOf = (state: Pick<PublicState, "sectors">, player: PlayerId) =>
  state.sectors.filter((s) => s.owner === player && s.building !== null);

/** Suma de niveles de los edificios de un tipo que posee un jugador. */
export const levelsOf = (
  state: Pick<PublicState, "sectors">,
  player: PlayerId,
  building: BuildingId,
) =>
  buildingsOf(state, player).reduce((sum, s) => sum + (s.building === building ? s.level : 0), 0);

/** Lo que produce un sector en cada cosecha, contando su Mina. */
export const yieldOf = (sector: Sector) =>
  sector.yield + (sector.building === "mine" ? sector.level * RULES.mineYield : 0);

/** Las tropas que un jugador tiene mejoradas. */
export const eliteOf = (player: Pick<Player, "tech">): UnitType[] =>
  UNIT_TYPES.filter((type) => player.tech[UNITS[type].elite] >= ELITE_LEVEL);

/** Dados con los que se defiende un sector sin tropas: los de su guardián o los de su Bastión. */
export function guardsOf(sector: Sector): number {
  if (countUnits(sector.units) > 0) return 0;
  return (
    sector.guardian || (sector.building === "bastion" ? sector.level * RULES.bastionGuards : 0)
  );
}

/** Defensas que da el edificio de un sector a quien lo defiende. La primera ronda es la 0. */
export function wallsOf(sector: Sector, round: number): number {
  if (sector.building === "bastion") return RULES.bastionDefense * sector.level;
  return sector.building && round === 0 ? RULES.buildingDefense * sector.level : 0;
}

/** Si entrar en el sector provoca una batalla. */
export const isDefended = (sector: Sector, attacker: PlayerId) =>
  sector.guardian > 0 ||
  (sector.owner !== null &&
    sector.owner !== attacker &&
    (countUnits(sector.units) > 0 || sector.building === "bastion"));

/** Un bando de una batalla por este sector, con sus mejoras y edificios. */
export function forceOf(
  state: Pick<PublicState, "sectors" | "players">,
  side: Side,
  player: PlayerId | null,
  units: Units,
  sector: Sector,
  round: number,
): Force {
  const walls = side === "defense" ? wallsOf(sector, round) : 0;
  const guards = side === "defense" && countUnits(units) === 0 ? guardsOf(sector) : 0;
  if (guards > 0 || player === null)
    return { units: { ...noUnits(), colossus: guards }, elite: [], rerolls: 0, walls };
  const rerolls = levelsOf(state, player, "forge");
  return { units, elite: eliteOf(state.players[player]), rerolls, walls };
}
