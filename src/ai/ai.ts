import {
  type Action,
  addUnits,
  alliesOf,
  areAdjacent,
  BUILDING_IDS,
  BUILDINGS,
  type BuildingId,
  baseStrength,
  battleOdds,
  burnGain,
  CARDS,
  type CardId,
  type CardTarget,
  claimLimit,
  costOf,
  countUnits,
  damageOf,
  EFFECTS,
  FACTIONS,
  type GameView,
  hasTech,
  isDefended,
  legalActions,
  levelsOf,
  MISSIONS,
  type MissionId,
  missionProgress,
  neighbors,
  noUnits,
  type Player,
  type PlayerId,
  RULES,
  recruitCost,
  revengeKills,
  type Sector,
  type SpinRing,
  spinsOf,
  subtractUnits,
  type TechBranch,
  UNITS,
  type Units,
  weakest,
  yieldOf,
} from "../engine/index.ts";
import { overlooks, type Skill } from "./skill.ts";

/** La IA mide todo en puntos: un Dominio vale 10. */
const DOMINION = 10;
const RESOURCE = 1.3;
const CARD = 2.6;
/** Lo que vale una acción de más si queda con qué aprovecharla. */
const ACTION = 3;
/** Fuerza media de un guardián oculto por anillo. */
const HIDDEN_GUARDIAN = [0, 3.5, 2, 0] as const;
/** Una acción que vale menos que esto no compensa gastarla. */
const MIN_ACTION_VALUE = 0.4;

/** Elige una acción legal para el jugador de la vista, entre las que su nivel le deja ver. */
export function chooseAction(view: GameView, skill: Skill = "hard"): Action {
  if (view.battle) return chooseBattleCard(view, skill);
  const before = position(view, view.viewer);
  const hope = missionHope(view);
  const options = legalActions(view).filter((action) => !overlooks(view, action, skill));
  let best: Action | null = null;
  let bestValue = MIN_ACTION_VALUE;
  for (const action of options) {
    if (action.type === "endTurn" || action.type === "claim") continue;
    const value = actionValue(view, action, before) + missionValue(view, action, hope);
    if (value > bestValue) {
      best = action;
      bestValue = value;
    }
  }
  if (best) return best;
  // Las misiones se cumplen al final: durante el turno puede aparecer una mejor.
  const claims = options.filter((action) => action.type === "claim");
  claims.sort((a, b) => MISSIONS[b.mission].dominion - MISSIONS[a.mission].dominion);
  return claims[0] ?? { type: "endTurn" };
}

/** Lo que valen las misiones a la vista según lo cerca que están. */
function missionHope(view: GameView): number {
  const me = view.viewer;
  const time = Math.min(1, Math.max(0, roundsLeft(view) - 0.5) / 2);
  const done: { value: number; lasts: boolean }[] = [];
  let hope = 0;
  const add = (mission: MissionId, share: number) => {
    const { dominion, target, feat, pays } = MISSIONS[mission];
    const value = dominion * DOMINION;
    const progress = Math.min(1, missionProgress(view, me, mission) / target);
    if (progress === 1) done.push({ value: value * 0.95, lasts: !feat });
    else if (feat) hope += value * 0.12 * progress;
    else hope += value * (pays ? 0.3 : 0.45) * progress ** 2 * time * share;
  };
  // Un rival puede llegar antes a las públicas.
  for (const mission of view.missions) add(mission, 0.75);
  for (const mission of view.players[me].missions) if (mission) add(mission, 1);
  let claims = claimLimit(view, me) - view.claims;
  for (const { value, lasts } of done.sort((a, b) => b.value - a.value)) {
    if (claims-- > 0) hope += value;
    else if (lasts) hope += value * 0.6 * time;
  }
  return hope;
}

/** Lo que acerca una acción a las misiones, contando con que un ataque puede fallar. */
function missionValue(view: GameView, action: Action, hope: number): number {
  const me = view.viewer;
  const player = view.players[me];
  const gain = (after: GameView) => missionHope(after) - hope;
  switch (action.type) {
    case "march": {
      const from = view.sectors[action.from];
      const to = view.sectors[action.to];
      const left = withSector(view, from.id, { units: subtractUnits(from.units, action.units) });
      if (to.owner === me)
        return gain(withSector(left, to.id, { units: addUnits(to.units, action.units) }));
      return winChance(view, action.units, to, me) * gain(conquer(left, to, action.units));
    }
    case "recruit": {
      const sector = view.sectors[action.sector];
      const units = addUnits(sector.units, action.units);
      const souls = player.souls - recruitCost(sector, action.units);
      return gain(withSector(withMe(view, { souls }), sector.id, { units }));
    }
    case "build":
    case "improve": {
      const sector = view.sectors[action.sector];
      const building = action.type === "build" ? action.building : sector.building;
      if (!building) return 0;
      const { souls, brimstone } = player;
      const left = { souls, brimstone: brimstone - BUILDINGS[building].cost };
      if (building === "mine")
        left[sector.terrain === "souls" ? "souls" : "brimstone"] += RULES.mineYield;
      const change = { building, level: sector.level + 1 };
      return gain(withSector(withMe(view, left), sector.id, change));
    }
    case "train": {
      const brimstone = player.brimstone - (UNITS[action.unit].training ?? 0);
      return gain(withMe(view, { brimstone, elite: [...player.elite, action.unit] }));
    }
    case "research": {
      const level = player.tech[action.branch];
      const brimstone = player.brimstone - RULES.techCost[level];
      return gain(
        withMe(view, { brimstone, tech: { ...player.tech, [action.branch]: level + 1 } }),
      );
    }
    case "twist":
      return gain(spun(view, [[action.ring, action.spin]]));
    case "card": {
      const { card, target = {} } = action;
      const value = gain(afterCard(view, card, target));
      const from = view.sectors[target.sector ?? 0];
      const to = view.sectors[target.sector2 ?? 0];
      if (card !== "rift" || to.owner === me) return value;
      const win = winChance(view, from.units, to, me);
      return win * value + (1 - win) * gain(payCard(view, card));
    }
    default:
      return 0;
  }
}

/** El tablero tras pagar una carta, sin su efecto. */
function payCard(view: GameView, card: CardId): GameView {
  const { resource, cost, kind } = CARDS[card];
  const paid = withMe(view, { [resource]: view.players[view.viewer][resource] - cost });
  if (kind !== "cataclysm") return paid;
  return { ...paid, feats: { ...view.feats, cataclysms: view.feats.cataclysms + 1 } };
}

/** El tablero después de una carta, en lo que cambia para las misiones propias. */
function afterCard(view: GameView, card: CardId, target: CardTarget): GameView {
  const me = view.viewer;
  const next = payCard(view, card);
  const sector = view.sectors[target.sector ?? 0];
  const other = view.sectors[target.sector2 ?? 0];
  switch (card) {
    case "gear":
    case "vortex":
    case "surge":
    case "maelstrom":
      return spun(next, spinsOf(card, target.ring ?? 1, target.steps ?? 1));
    case "fault":
      return withSector(withSector(next, sector.id, { index: other.index }), other.id, {
        index: sector.index,
      });
    case "rift": {
      const left = withSector(next, sector.id, { units: noUnits() });
      return other.owner === me
        ? withSector(left, other.id, { units: addUnits(other.units, sector.units) })
        : conquer(left, other, sector.units);
    }
    case "horde":
      return withSector(next, sector.id, {
        units: { ...sector.units, imp: sector.units.imp + EFFECTS.hordeImps },
      });
    case "plague":
      return { ...next, feats: { ...next.feats, kills: next.feats.kills + 1 } };
    case "defile":
      return withSector(next, sector.id, { terrain: "ruins" });
    default:
      return next;
  }
}

/** El tablero después de girar anillos en el turno propio. */
function spun(view: GameView, spins: [SpinRing, number][]): GameView {
  const rotation = [...view.rotation] as GameView["rotation"];
  let total = view.feats.spins;
  for (const [ring, steps] of spins) {
    rotation[ring] += steps;
    total += Math.abs(steps);
  }
  return { ...view, rotation, feats: { ...view.feats, spins: total } };
}

/** El tablero si estas tropas ganan el sector. */
function conquer(view: GameView, target: Sector, units: Units): GameView {
  const me = view.viewer;
  const { feats, players } = view;
  const rival = target.owner;
  const fought = rival !== null && isDefended(target, me);
  const guarded = target.guardian >= RULES.strongGuardian;
  const won = withSector(view, target.id, { owner: me, units, guardian: 0 });
  return {
    ...won,
    feats: {
      ...feats,
      captures: feats.captures + 1,
      raids: feats.raids + (rival !== null && target.building ? 1 : 0),
      guardians: feats.guardians + (guarded ? 1 : 0),
      wins: feats.wins + (fought ? 1 : 0),
      centerWins: feats.centerWins + (fought && target.ring < 2 ? 1 : 0),
      upsets: feats.upsets + (fought && players[rival].dominion > players[me].dominion ? 1 : 0),
      kills: feats.kills + (fought ? Math.ceil(countUnits(target.units) / 2) : 0),
    },
  };
}

/** Rondas que quedan, según el límite y la marcha del líder. */
function roundsLeft(view: GameView): number {
  const lead = Math.max(...view.players.map((p) => p.dominion));
  const pace = Math.max(1.5, lead / view.round);
  const byGoal = Math.max(0.5, (RULES.dominionGoal - lead) / pace);
  return Math.min(RULES.maxRounds - view.round, byGoal) + 0.5;
}

/** Puntos por ronda que da cada nivel de un edificio especial. */
const SPECIAL_WORTH: Record<BuildingId, number> = {
  mine: 0,
  bastion: 0,
  portal: 0,
  altar: 6.8,
  pandemonium: 9,
  arena: 6.8,
  forge: 7,
};

/** Lo que vale poseer un sector lo que queda de partida. */
function sectorValue(view: GameView, sector: Sector): number {
  const rounds = Math.min(roundsLeft(view), 3.5);
  let perRound = 0;
  if (sector.terrain === "throne") perRound += RULES.throneDominion * DOMINION * 0.6;
  if (sector.terrain === "ruins") perRound += CARD * sector.yield + 1;
  // El osario y el cráter valen además por el edificio que admiten.
  if (sector.terrain === "bones" || sector.terrain === "crater")
    perRound += sector.yield * RESOURCE + 2;
  if (sector.terrain === null) perRound += 2.5 + (3 - sector.ring);
  if (sector.terrain === "souls" || sector.terrain === "brimstone") {
    perRound += yieldOf(sector) * RESOURCE;
  }
  if (sector.building) perRound += SPECIAL_WORTH[sector.building] * sector.level;
  return 1 + perRound * rounds * 0.6 + (sector.building ? 1.5 : 0);
}

const armyValue = (units: Units) => costOf(units) * RESOURCE * 0.8;

function defenseOf(view: GameView, sector: Sector, units = sector.units): number {
  if (!sector.revealed) return HIDDEN_GUARDIAN[sector.ring];
  return baseStrength(view, "defense", sector.owner, units, sector);
}

/** Ataque más fuerte que un rival puede lanzar ahora contra un sector. */
function threatTo(view: GameView, sector: Sector, me: PlayerId): number {
  let threat = 0;
  for (const other of view.sectors) {
    if (other.owner === null || other.owner === me || countUnits(other.units) === 0) continue;
    if (!areAdjacent(view, other, sector)) continue;
    const strength = baseStrength(view, "attack", other.owner, other.units, sector);
    threat = Math.max(threat, strength);
  }
  return threat;
}

/** Riesgo de perder un sector propio con la guarnición indicada. */
function risk(view: GameView, sector: Sector, me: PlayerId, units: Units): number {
  if (sector.home === me) return 0;
  const threat = threatTo(view, sector, me);
  if (threat === 0) return 0;
  if (countUnits(units) === 0 && sector.building !== "bastion") return 0.7;
  const guarded = { ...sector, owner: me, units, guardian: 0 };
  return 0.7 * battleOdds(threat, baseStrength(view, "defense", me, units, guarded)).win;
}

/** Probabilidad de quedarse un sector ajeno al entrar en él. */
function winChance(view: GameView, units: Units, target: Sector, me: PlayerId): number {
  const hidden = !target.revealed && HIDDEN_GUARDIAN[target.ring] > 0;
  if (!hidden && !isDefended(target, me)) return 1;
  return battleOdds(baseStrength(view, "attack", me, units, target), defenseOf(view, target)).win;
}

/** Lo que valen las cartas del Coliseo al vencer a otro demonio: las que caben tras jugar `played`. */
function arenaSpoils(view: GameView, me: PlayerId, played: number): number {
  const room = RULES.handLimit - view.players[me].hand.length + played;
  return Math.min(levelsOf(view, me, "arena") * RULES.arenaCards, room) * CARD * 0.8;
}

/** Valor esperado de que un ejército entre en un sector ajeno, sin contar lo que deja atrás. */
function assault(view: GameView, units: Units, target: Sector, me: PlayerId): number {
  const prize = sectorValue(view, target);
  const denial = target.owner === null ? 0 : sectorValue(view, target) * 0.35;
  const hidden = !target.revealed && HIDDEN_GUARDIAN[target.ring] > 0;
  if (!hidden && !isDefended(target, me)) {
    return (prize + denial) * (1 - risk(view, target, me, units));
  }
  const odds = battleOdds(baseStrength(view, "attack", me, units, target), defenseOf(view, target));
  const fallen = Math.ceil(countUnits(units) / 2);
  const devoured =
    view.players[me].faction === "belcebu" ? FACTIONS.belcebu.soulsPerOwnDeath * RESOURCE : 0;
  const half = armyValue(weakest(units, fallen)) - fallen * devoured;
  const kills = armyValue(weakest(target.units, Math.ceil(countUnits(target.units) / 2))) * 0.7;
  const leader = Math.max(...view.players.filter((p) => p.id !== me).map((p) => p.dominion));
  const spite = target.owner !== null && view.players[target.owner].dominion === leader ? 2 : 0;
  const won =
    (prize + denial) * (1 - risk(view, target, me, units)) +
    (target.owner === null ? 0 : arenaSpoils(view, me, 0)) +
    kills +
    spite +
    (view.players[me].faction === "baal" ? FACTIONS.baal.plunder * RESOURCE : 0);
  const pyrrhicCost = countUnits(units) > 1 ? armyValue(weakest(units, 1)) - devoured : 0;
  return odds.win * won - odds.pyrrhic * pyrrhicCost - (1 - odds.win) * (half + 2);
}

/** Valor de cómo están colocados los ejércitos: oportunidades propias menos riesgos. */
function position(view: GameView, me: PlayerId): number {
  let value = 0;
  for (const sector of view.sectors) {
    if (sector.owner !== me) continue;
    value -= risk(view, sector, me, sector.units) * sectorValue(view, sector);
    if (countUnits(sector.units) === 0) continue;
    let best = 0;
    for (const target of neighbors(view, sector)) {
      if (target.owner === me || target.home !== null) continue;
      best = Math.max(best, assault(view, sector.units, target, me));
    }
    value += best * 0.5;
  }
  return value;
}

function actionValue(view: GameView, action: Action, before: number): number {
  const me = view.viewer;
  const player = view.players[me];
  switch (action.type) {
    case "march":
      return marchValue(view, action.from, action.to, action.units, before);
    case "recruit": {
      const sector = view.sectors[action.sector];
      const cost = recruitCost(sector, action.units);
      const after = withSector(view, sector.id, {
        units: addUnits(sector.units, action.units),
      });
      const crowd = countUnits(after.sectors[sector.id].units) / RULES.stackLimit;
      const urgency = Math.min(1, roundsLeft(view) / 2);
      return (
        (damageOf(action.units) * 2.4 * urgency +
          (position(after, me) - before) * 0.8 -
          cost * RESOURCE * 0.7) *
        (1.1 - 0.3 * crowd)
      );
    }
    case "build": {
      const sector = view.sectors[action.sector];
      const cost = BUILDINGS[action.building].cost * RESOURCE;
      const raised = { ...sector, building: action.building, level: 1 };
      const safety = 1 - risk(view, raised, me, sector.units);
      const rounds = Math.min(roundsLeft(view), 4);
      const refund = action.building === "pandemonium" ? RULES.pandemoniumActions * ACTION : 0;
      if (BUILDINGS[action.building].special)
        return SPECIAL_WORTH[action.building] * rounds * 0.7 * safety + refund - cost;
      if (action.building === "mine")
        return RULES.mineYield * RESOURCE * rounds * 0.83 * safety - cost;
      if (action.building === "portal") {
        const portals = view.sectors.filter((s) => s.owner === me && s.building === "portal");
        const reach = sector.ring === 1 ? 14 : sector.ring === 2 ? 11 : 1;
        return portals.length > 0 ? -1 : reach * safety * Math.min(1, rounds / 3) - cost * 0.6;
      }
      const after = withSector(view, sector.id, { building: "bastion", level: 1 });
      const saved = position(after, me) - before;
      const reserved = sector.terrain === "throne" ? 5 : -1;
      return saved * 1.5 + reserved - cost * 0.5;
    }
    case "improve": {
      const sector = view.sectors[action.sector];
      const { building } = sector;
      if (!building) return -1;
      const cost = BUILDINGS[building].cost * RESOURCE;
      const rounds = Math.min(roundsLeft(view), 4);
      const safety = 1 - risk(view, { ...sector, level: 2 }, me, sector.units);
      if (BUILDINGS[building].special)
        return SPECIAL_WORTH[building] * rounds * 0.7 * safety - cost;
      if (building === "mine") return RULES.mineYield * RESOURCE * rounds * 0.83 * safety - cost;
      if (building === "portal") return 2 * rounds * safety - cost;
      const after = withSector(view, sector.id, { level: 2 });
      return (position(after, me) - before) * 1.5 - cost * 0.5;
    }
    case "train": {
      const armies = view.sectors.filter((s) => s.owner === me && s.units[action.unit] > 0);
      const strength =
        action.unit === "colossus"
          ? armies.reduce((sum, s) => sum + s.units.colossus, 0)
          : armies.length;
      const rounds = Math.min(roundsLeft(view), 4);
      return (0.6 + strength) * 1.8 * rounds - (UNITS[action.unit].training ?? 0) * RESOURCE * 0.8;
    }
    case "research":
      return researchValue(view, action.branch);
    case "swap": {
      const { target, dominion } = MISSIONS[action.mission];
      const progress = missionProgress(view, me, action.mission) / target;
      return 4.5 - Math.min(1, progress) ** 2 * dominion * DOMINION * 0.5;
    }
    case "card":
      return cardValue(view, action.card, action.target ?? {}, before);
    case "offering":
      return Math.min(RULES.offeringCards, RULES.handLimit - player.hand.length) * CARD * 0.8;
    case "burn":
      return burnValue(view, action.card, action.gain);
    case "twist":
      return (
        spinValue(view, [[action.ring, action.spin]], before) +
        FACTIONS.leviatan.twistSouls * RESOURCE
      );
    default:
      return 0;
  }
}

/** Lo que abre el siguiente nivel de una rama en lo que queda de partida. */
function researchValue(view: GameView, branch: TechBranch): number {
  const me = view.viewer;
  const player = view.players[me];
  const level = player.tech[branch] + 1;
  const rounds = Math.min(roundsLeft(view) - 0.5, 5);
  let perRound = 2;
  for (const building of BUILDING_IDS) {
    const { tech, terrains } = BUILDINGS[building];
    if (tech?.branch !== branch || tech.level !== level) continue;
    const site = view.sectors.some(
      (s) => s.owner === me && !s.building && s.terrain && terrains?.includes(s.terrain),
    );
    perRound += SPECIAL_WORTH[building] * (site ? 0.6 : 0.2);
  }
  if (level === 2 && branch !== "industry") perRound += 3;
  // El primer nivel III abre la unidad propia; todos dejan algo sin coste de acción.
  if (level === 3) perRound += Math.max(...Object.values(player.tech)) > 2 ? 4 : 10;
  return perRound * rounds - RULES.techCost[level - 1] * RESOURCE * 0.8;
}

function marchValue(
  view: GameView,
  fromId: number,
  toId: number,
  units: Units,
  before: number,
): number {
  const me = view.viewer;
  const from = view.sectors[fromId];
  const to = view.sectors[toId];
  const left = subtractUnits(from.units, units);
  if (to.owner === me) {
    const moved = withSector(view, fromId, { units: left });
    const arrived = withSector(moved, toId, {
      units: addUnits(to.units, units),
    });
    const inward = (from.ring - to.ring) * 0.4;
    return (position(arrived, me) - before) * 0.7 + inward - 0.6;
  }
  const exposed =
    (risk(view, from, me, left) - risk(view, from, me, from.units)) * sectorValue(view, from);
  return assault(view, units, to, me) - Math.max(0, exposed) - countUnits(units) * 0.15;
}

function cardValue(view: GameView, card: CardId, target: CardTarget, before: number): number {
  const me = view.viewer;
  const cost = CARDS[card].cost * RESOURCE * 0.7;
  const player = view.players[me];
  const late = Math.min(1, roundsLeft(view) / 3);
  const sector = view.sectors[target.sector ?? 0];
  const other = view.sectors[target.sector2 ?? 0];
  switch (card) {
    case "tithe":
      return 5;
    case "alchemy":
      return player.brimstone < 5 ? 2.5 * late : 0;
    case "eye":
      return (
        Math.min(EFFECTS.eyeCards, RULES.handLimit - player.hand.length + 1) * CARD * 0.7 - cost
      );
    case "thief":
      return CARD * 1.3 - cost;
    case "frenzy":
      return view.actionsLeft === 0 && player.souls + player.brimstone >= 5 ? 4 : 0;
    case "horde": {
      const units = { ...sector.units, imp: sector.units.imp + EFFECTS.hordeImps };
      const after = withSector(view, sector.id, { units });
      return 2.5 * late + (position(after, me) - before) * 0.8 - cost;
    }
    case "plague": {
      const units = subtractUnits(sector.units, weakest(sector.units, 1));
      const after = withSector(view, sector.id, { units });
      return armyValue(weakest(sector.units, 1)) + (position(after, me) - before) * 0.8 - cost;
    }
    case "bribe": {
      const after = withSector(view, sector.id, { revealed: true, guardian: 0 });
      return (position(after, me) - before) * 0.9 - cost - CARD * 0.3;
    }
    case "gear":
    case "vortex":
    case "surge":
    case "maelstrom": {
      const spins = spinsOf(card, target.ring ?? 1, target.steps ?? 1);
      const refund = card === "surge" ? EFFECTS.surgeActions * ACTION : 0;
      return spinValue(view, spins, before) + refund - cost - CARD * 0.5;
    }
    case "clock": {
      // Cambiar la rueda vale la diferencia entre el giro elegido y el anunciado.
      const chosen = spinValue(view, [[target.ring ?? 1, target.steps ?? 1]], before);
      const announced = spinValue(view, [[view.wheel.ring, view.wheel.spin]], before);
      const room = RULES.handLimit - player.hand.length + 1;
      const drawn = Math.min(EFFECTS.clockCards, room) * CARD * 0.7;
      return (chosen - announced) * 0.5 + drawn - cost - CARD * 0.5;
    }
    case "quake": {
      if (sector.owner === me || sector.owner === null || !sector.building) return -5;
      return (4 + SPECIAL_WORTH[sector.building]) * late - cost;
    }
    case "eruption":
      return RESOURCE * Math.min(roundsLeft(view), 5) * 0.9 - cost;
    case "defile": {
      // Vale por el Altar que se podrá levantar después.
      const ruins = { ...sector, terrain: "ruins" as const, yield: 1 };
      const altar = SPECIAL_WORTH.altar * Math.min(roundsLeft(view) - 1, 4) * 0.4;
      const safety = 1 - risk(view, sector, me, sector.units);
      const ready = hasTech(view.players[me], BUILDINGS.altar.tech) ? 1 : 0.4;
      return altar * safety * ready + sectorValue(view, ruins) - sectorValue(view, sector) - cost;
    }
    case "awaken": {
      if (sector.owner === null || sector.owner === me) return -5;
      const leader = Math.max(...view.players.map((p) => p.dominion));
      const spite = view.players[sector.owner].dominion === leader ? 2 : 0;
      return sectorValue(view, sector) * 0.6 + spite - cost - CARD * 0.5;
    }
    case "fault": {
      const swapped = withSector(withSector(view, sector.id, { index: other.index }), other.id, {
        index: sector.index,
      });
      return (position(swapped, me) - before) * 0.8 - cost - CARD * 0.5;
    }
    case "rift":
      return marchValue(view, sector.id, other.id, sector.units, before) - cost - CARD * 0.5;
    default:
      return -5;
  }
}

/** Quemar compensa con la mano llena, para hacer sitio a la siguiente. */
function burnValue(view: GameView, card: CardId, gain: "souls" | "brimstone"): number {
  const player = view.players[view.viewer];
  const extra = burnGain(player.faction) - RULES.burnGain;
  if (player.hand.length < RULES.handLimit - extra) return -1;
  return 0.5 + extra + (player[gain] < 4 ? 0.3 : 0) - CARDS[card].cost * 0.05;
}

const spinValue = (view: GameView, spins: [SpinRing, number][], before: number) =>
  (position(spun(view, spins), view.viewer) - before) * 0.8;

function withSector(view: GameView, id: number, change: Partial<Sector>): GameView {
  return { ...view, sectors: view.sectors.map((s) => (s.id === id ? { ...s, ...change } : s)) };
}

function withMe(view: GameView, change: Partial<Player>): GameView {
  return {
    ...view,
    players: view.players.map((p) => (p.id === view.viewer ? { ...p, ...change } : p)),
  };
}

function chooseBattleCard(view: GameView, skill: Skill): Action {
  const { battle, viewer } = view;
  if (!battle) return { type: "endTurn" };
  const target = view.sectors[battle.to];
  const attacking = battle.attacker === viewer;
  const attack = baseStrength(view, "attack", battle.attacker, battle.units, target);
  const defense = defenseOf(view, target);
  const mine = attacking ? battle.units : target.units;
  // Las misiones cumplidas este turno son de quien ataca: no gastan el límite de quien defiende.
  const calm = { ...view, claims: 0 };
  const { stands } = view.players[viewer];
  const mission = attacking
    ? Math.max(0, missionValue(view, { ...battle, type: "march" }, missionHope(view)))
    : missionHope(withMe(calm, { stands: stands + 1 })) - missionHope(calm);
  const stake =
    sectorValue(view, target) + armyValue(weakest(mine, Math.ceil(countUnits(mine) / 2))) + mission;
  const armies = {
    attack: battle.units,
    defense: target.units,
    allies: alliesOf(view, target),
  };
  const rival = attacking ? target.units : battle.units;
  const rivalCards =
    battle.defender === null
      ? 0
      : view.players[attacking ? battle.defender : battle.attacker].hand.length;
  let best: Action = { type: "battleCard", card: null };
  let bestValue = Number.NEGATIVE_INFINITY;
  for (const action of legalActions(view)) {
    if (action.type !== "battleCard") continue;
    const { card } = action;
    if (card && overlooks(view, action, skill)) continue;
    const odds = attacking
      ? battleOdds(attack, defense, card, null, armies)
      : battleOdds(attack, defense, null, card, armies);
    const chance = attacking ? odds.win : 1 - odds.win;
    let extra = 0;
    if (card === "fodder")
      extra = (1 - chance) * armyValue(weakest(mine, Math.ceil(countUnits(mine) / 2)));
    if (card === "revenge" && !attacking)
      extra = (1 - chance) * armyValue(weakest(rival, revengeKills(countUnits(rival)))) * 0.8;
    if (card === "carnage")
      extra = chance * armyValue(weakest(rival, Math.floor(countUnits(rival) / 2))) * 0.8;
    if (card === "spoils") extra = chance * EFFECTS.spoilsSouls * RESOURCE;
    if (card === "silence") extra = Math.min(rivalCards, 4) * 0.02 * stake;
    if (battle.defender !== null) extra += chance * arenaSpoils(view, viewer, card ? 1 : 0);
    const cost = card ? CARDS[card].cost * RESOURCE + CARD * 0.6 : 0;
    const value = chance * stake + extra - cost;
    if (value > bestValue) {
      best = action;
      bestValue = value;
    }
  }
  return best;
}
