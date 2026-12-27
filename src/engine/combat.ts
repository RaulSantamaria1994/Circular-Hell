import { countUnits, damageOf } from "./board.ts";
import { EFFECTS, FACTIONS, RULES } from "./data.ts";
import type { BattleCardId, PlayerId, PublicState, Sector, Units } from "./types.ts";

type Side = "attack" | "defense";

/** Daño fijo de un bando: tropas, mejoras, facción, edificio y guardián. Sin dado ni carta. */
export function baseStrength(
  state: Pick<PublicState, "players">,
  side: Side,
  player: PlayerId | null,
  units: Units,
  sector: Sector,
): number {
  if (player === null) return sector.guardian;
  const { faction, upgrades } = state.players[player];
  let total = damageOf(units);
  if (upgrades.includes("claws") && units.imp > 0) total += EFFECTS.claws;
  if (upgrades.includes("fangs") && units.hound > 0) total += EFFECTS.fangs;
  if (upgrades.includes("obsidian")) total += units.colossus * EFFECTS.obsidianPerColossus;
  if (side === "attack" && faction === "baal") total += FACTIONS.baal.attack;
  if (side === "defense" && sector.building === "bastion") {
    total += RULES.bastionDefense + (upgrades.includes("walls") ? EFFECTS.walls : 0);
  }
  return total;
}

export const cardStrength = (card: BattleCardId | null) =>
  card === "fury" ? EFFECTS.fury : card === "smash" ? EFFECTS.smash : 0;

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

export function battleOdds(
  attack: number,
  defense: number,
  attackCard: BattleCardId | null = null,
  defenseCard: BattleCardId | null = null,
): Odds {
  const attackDie = dieOdds(attackCard, defenseCard);
  const defenseDie = dieOdds(defenseCard, attackCard);
  const lead = attack + cardStrength(attackCard) - defense - cardStrength(defenseCard);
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
