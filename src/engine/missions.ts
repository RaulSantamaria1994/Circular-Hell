import { countUnits, neighbors, SLOTS, slotsOf } from "./board.ts";
import { levelsOf } from "./combat.ts";
import { BUILDINGS, MISSIONS, RULES, TECH_BRANCHES, type UNITS } from "./data.ts";
import type { MissionId, Player, PlayerId, PublicState, Requirement, Terrain } from "./types.ts";

type Board = Pick<PublicState, "sectors" | "players" | "rotation" | "feats" | "active">;

/** Si un jugador tiene la tecnología que pide un edificio o una tropa. */
export function hasTech(player: Player, need: Requirement | null): boolean {
  if (!need) return true;
  if (need.branch) return player.tech[need.branch] >= need.level;
  return TECH_BRANCHES.some((branch) => player.tech[branch] >= need.level);
}

/** Cuántas misiones puede cumplir un jugador en un turno. */
export const claimLimit = (state: Pick<PublicState, "sectors">, player: PlayerId) =>
  RULES.claimsPerTurn[levelsOf(state, player, "pandemonium")];

/** Cuántas misiones secretas repone un jugador en su cosecha. */
export const secretLimit = (state: Pick<PublicState, "sectors">, player: PlayerId) =>
  RULES.secretMissions + levelsOf(state, player, "altar") * RULES.altarMissions;

/** Lo que lleva hecho un jugador de una misión. Se cumple al llegar a `MISSIONS[mission].target`. */
export function missionProgress(state: Board, id: PlayerId, mission: MissionId): number {
  const player = state.players[id];
  const land = state.sectors.filter((s) => s.owner === id);
  const count = (terrain: Terrain) => land.filter((s) => s.terrain === terrain).length;
  const inRing = (ring: number) => land.filter((s) => s.ring === ring).length;
  const troops = (type: keyof typeof UNITS) => land.reduce((sum, s) => sum + s.units[type], 0);
  const feat = (value: number) => (state.active === id ? value : 0);
  switch (mission) {
    case "lands":
      return land.length;
    case "middle":
      return inRing(2);
    case "inner":
      return inRing(1);
    case "column": {
      let best = 0;
      const covered = land.filter((s) => s.ring > 0).map((s) => slotsOf(state, s));
      for (let slot = 0; slot < SLOTS; slot++)
        best = Math.max(best, covered.filter((slots) => slots.includes(slot)).length);
      return best;
    }
    case "court":
      return land.reduce((sum, s) => sum + (s.terrain === "throne" ? countUnits(s.units) : 0), 0);
    case "wells":
      return count("souls");
    case "veins":
      return count("brimstone");
    case "relics":
      return [count("ruins"), count("bones"), count("crater")].filter((n) => n > 0).length;
    case "builder":
      return land.filter((s) => s.building).length;
    case "temples":
      return new Set(
        land.flatMap((s) => (s.building && BUILDINGS[s.building].special ? [s.building] : [])),
      ).size;
    case "masters":
      return land.filter((s) => s.level > 1).length;
    case "host":
      return Math.max(0, ...land.filter((s) => s.home === null).map((s) => countUnits(s.units)));
    case "legion":
      return land.reduce((sum, s) => sum + countUnits(s.units), 0);
    case "giants":
      return troops("colossus");
    case "elites":
      return troops("wraith") + troops("reaver") + troops("champion");
    case "veterans":
      return player.elite.length;
    case "scholar":
      return TECH_BRANCHES.reduce((sum, branch) => sum + player.tech[branch], 0);
    case "master":
      return Math.max(...TECH_BRANCHES.map((branch) => player.tech[branch]));
    case "soulTribute":
      return player.souls;
    case "fireTribute":
      return player.brimstone;
    case "rampart":
      return land.filter((s) => s.building === "bastion").length;
    case "siege": {
      const rivals = land
        .filter((s) => countUnits(s.units) > 0)
        .flatMap((s) => neighbors(state, s).map((other) => other.owner));
      return new Set(rivals.filter((owner) => owner !== null && owner !== id)).size;
    }
    case "conqueror":
      return feat(state.feats.wins);
    case "heart":
      return feat(state.feats.centerWins);
    case "rebel":
      return feat(state.feats.upsets);
    case "slaughter":
      return feat(state.feats.kills);
    case "raid":
      return feat(state.feats.raids);
    case "spree":
      return feat(state.feats.captures);
    case "hunter":
      return feat(state.feats.guardians);
    case "chaos":
      return feat(state.feats.cataclysms);
    case "whirl":
      return feat(state.feats.spins);
    case "holdout":
      return player.stands;
  }
}

export const missionDone = (state: Board, id: PlayerId, mission: MissionId) =>
  missionProgress(state, id, mission) >= MISSIONS[mission].target;
