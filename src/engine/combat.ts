import { areAdjacent, countUnits, damageOf, neighbors, noUnits } from "./board.ts";
import { CHAMPIONS, EFFECTS, FACTIONS, RULES } from "./data.ts";
import type { BattleCardId, BuildingId, PlayerId, PublicState, Sector, Units } from "./types.ts";

export type Side = "attack" | "defense";
type Board = Pick<PublicState, "sectors" | "rotation">;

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

/** Ejércitos vecinos del dueño de un sector, que acuden con Refuerzos. */
export const alliesOf = (state: Board, sector: Sector) =>
  sector.owner === null
    ? 0
    : neighbors(state, sector).filter((s) => s.owner === sector.owner && countUnits(s.units) > 0)
        .length;

/** Daño fijo de un bando: tropas, mejoras, facción, edificios y guardián. Sin dado ni carta. */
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

/** Lo que suma una carta a la fuerza del bando que la juega. `allies` son sus ejércitos vecinos. */
export function cardStrength(
  card: BattleCardId | null,
  side: Side,
  units: Units,
  allies: number,
): number {
  if (card === "fury") return EFFECTS.fury;
  if (card === "smash") return EFFECTS.smash;
  if (card === "carnage") return EFFECTS.carnage;
  if (card === "ambush") return side === "defense" ? EFFECTS.ambush : 0;
  if (card === "rescue") return side === "defense" ? allies * EFFECTS.rescuePerArmy : 0;
  if (card === "stampede") return units.hound * EFFECTS.stampedePerHound;
  if (card === "swarm") return units.imp * EFFECTS.swarmPerImp;
  return 0;
}

/** Lo que produce un sector en cada cosecha, contando su Mina. */
export const yieldOf = (sector: Sector) =>
  sector.yield + (sector.building === "mine" ? sector.level * RULES.mineYield : 0);

/** Cuántas tropas de un ejército atacante mata Represalia: la mitad, nunca la última. */
export const revengeKills = (size: number) => Math.min(size - 1, Math.ceil(size / 2));

/** La carta que surte efecto: ninguna si el rival juega Silencio. */
export const effectiveCard = (own: BattleCardId | null, rival: BattleCardId | null) =>
  rival === "silence" ? null : own;

/** Si entrar en el sector provoca una batalla. */
export const isDefended = (sector: Sector, attacker: PlayerId) =>
  sector.guardian > 0 ||
  (sector.owner !== null &&
    sector.owner !== attacker &&
    (countUnits(sector.units) > 0 || sector.building === "bastion"));

/** Reparto de resultados del dado de un bando, según su carta y la del rival. */
function dieOdds(own: BattleCardId | null, rival: BattleCardId | null): number[] {
  if (rival === "curse") return [1, 0, 0, 0, 0, 0];
  if (own === "loaded") return [1, 3, 5, 7, 9, 11].map((n) => n / 36);
  return Array(6).fill(1 / 6);
}

export interface Odds {
  win: number;
  /** Probabilidad de ganar por poco y perder una tropa. */
  pyrrhic: number;
}

/** Probabilidades de quien ataca. `armies` hace falta con cartas que cuentan tropas o ejércitos. */
export function battleOdds(
  attack: number,
  defense: number,
  attackPlay: BattleCardId | null = null,
  defensePlay: BattleCardId | null = null,
  armies = { attack: noUnits(), defense: noUnits(), allies: 0 },
): Odds {
  const attackCard = effectiveCard(attackPlay, defensePlay);
  const defenseCard = effectiveCard(defensePlay, attackPlay);
  const attackDie = dieOdds(attackCard, defenseCard);
  const defenseDie = dieOdds(defenseCard, attackCard);
  const lead =
    attack +
    cardStrength(attackCard, "attack", armies.attack, 0) -
    defense -
    cardStrength(defenseCard, "defense", armies.defense, armies.allies);
  const odds: Odds = { win: 0, pyrrhic: 0 };
  for (let a = 0; a < 6; a++)
    for (let d = 0; d < 6; d++) {
      const margin = lead + a - d;
      const chance = attackDie[a] * defenseDie[d];
      if (margin > 0) odds.win += chance;
      if (margin > 0 && margin <= RULES.pyrrhicMargin) odds.pyrrhic += chance;
    }
  return odds;
}
