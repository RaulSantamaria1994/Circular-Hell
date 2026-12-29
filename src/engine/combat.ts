import { areAdjacent, type Board, countUnits, damageOf } from "./board.ts";
import { CHAMPIONS, EFFECTS, FACTIONS, RULES } from "./data.ts";
import type { BuildingId, PlayerId, PublicState, Sector, Units } from "./types.ts";

export type Side = "attack" | "defense";

export const buildingsOf = (state: Pick<PublicState, "sectors">, player: PlayerId) =>
  state.sectors.filter((s) => s.owner === player && s.building !== null);

/** Suma de niveles de los edificios de un tipo que posee un jugador. */
export const levelsOf = (
  state: Pick<PublicState, "sectors">,
  player: PlayerId,
  building: BuildingId,
) =>
  buildingsOf(state, player).reduce((sum, s) => sum + (s.building === building ? s.level : 0), 0);

/** Lo que suman a la defensa de un sector los Bastiones vecinos de su dueño. */
export const reachOf = (state: Board, sector: Sector) =>
  state.sectors.reduce(
    (sum, s) =>
      s.building === "bastion" && s.owner === sector.owner && areAdjacent(state, s, sector)
        ? sum + RULES.bastionReach[s.level]
        : sum,
    0,
  );

/** Daño fijo de un bando: tropas, mejoras, facción, edificios y guardián. Sin el dado. */
export function baseStrength(
  state: Board & Pick<PublicState, "players">,
  side: Side,
  player: PlayerId | null,
  units: Units,
  sector: Sector,
): number {
  if (player === null) return sector.guardian;
  const { faction, elite } = state.players[player];
  let total = damageOf(units);
  if (elite.includes("imp") && units.imp > 0) total += EFFECTS.elite;
  if (elite.includes("hound") && units.hound > 0) total += EFFECTS.elite;
  if (elite.includes("colossus")) total += units.colossus * EFFECTS.elite;
  if (countUnits(units) > 0) total += levelsOf(state, player, "forge");
  if (side === "attack" && faction === "baal")
    total += FACTIONS.baal.attack + units.champion * CHAMPIONS.baalAttack;
  if (side === "defense") {
    if (sector.building === "bastion") total += RULES.bastionDefense[sector.level];
    else if (sector.building && countUnits(units) > 0)
      total += RULES.buildingDefense * sector.level;
    total += reachOf(state, sector);
  }
  return total;
}

/** Lo que produce un sector en cada cosecha, contando su Mina. */
export const yieldOf = (sector: Sector) =>
  sector.yield + (sector.building === "mine" ? sector.level * RULES.mineYield : 0);

/** Si entrar en el sector provoca una batalla. */
export const isDefended = (sector: Sector, attacker: PlayerId) =>
  sector.guardian > 0 ||
  (sector.owner !== null &&
    sector.owner !== attacker &&
    (countUnits(sector.units) > 0 || sector.building === "bastion"));

export interface Odds {
  win: number;
  /** Probabilidad de ganar por poco y perder una tropa. */
  pyrrhic: number;
}

/** Probabilidades de quien ataca, según la fuerza de cada bando. */
export function battleOdds(attack: number, defense: number): Odds {
  const odds: Odds = { win: 0, pyrrhic: 0 };
  for (let a = 0; a < 6; a++)
    for (let d = 0; d < 6; d++) {
      const margin = attack + a - defense - d;
      if (margin > 0) odds.win += 1 / 36;
      if (margin > 0 && margin <= RULES.pyrrhicMargin) odds.pyrrhic += 1 / 36;
    }
  return odds;
}
