import {
  type Action,
  addUnits,
  areAdjacent,
  BUILDINGS,
  type BuildingId,
  baseStrength,
  battleOdds,
  CARDS,
  type CardId,
  type CardTarget,
  costOf,
  countUnits,
  damageOf,
  EFFECTS,
  FACTIONS,
  type GameView,
  isDefended,
  legalActions,
  levelsOf,
  neighbors,
  type PlayerId,
  RULES,
  recruitCost,
  type Sector,
  subtractUnits,
  UNITS,
  type Units,
  weakest,
} from "../engine/index.ts";

/** La IA mide todo en puntos: un Dominio vale 10. */
const DOMINION = 10;
const RESOURCE = 1.3;
const CARD = 2.6;
/** Fuerza media de un guardián oculto por anillo. */
const HIDDEN_GUARDIAN = [0, 3.5, 2, 0] as const;
/** Una acción que vale menos que esto no compensa gastarla. */
const MIN_ACTION_VALUE = 0.4;

/** Elige una acción legal para el jugador de la vista. */
export function chooseAction(view: GameView): Action {
  if (view.battle) return chooseBattleCard(view);
  const me = view.viewer;
  const before = position(view, me);
  let best: Action = { type: "endTurn" };
  let bestValue = MIN_ACTION_VALUE;
  for (const action of legalActions(view)) {
    if (action.type === "endTurn") continue;
    const value = actionValue(view, action, before);
    if (value > bestValue) {
      best = action;
      bestValue = value;
    }
  }
  return best;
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
  altar: DOMINION,
  pandemonium: DOMINION,
  arena: DOMINION * 0.7,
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
    const mined = sector.building === "mine" ? 1 + sector.level : 1;
    perRound += sector.yield * mined * RESOURCE;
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
  const glory = view.arenaUsed ? 0 : levelsOf(view, me, "arena");
  const won =
    (prize + denial) * (1 - risk(view, target, me, units)) +
    (target.owner === null ? 0 : DOMINION * (RULES.battleDominion + glory)) +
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
      const safety = 1 - risk(view, sector, me, sector.units);
      const rounds = Math.min(roundsLeft(view), 4);
      if (BUILDINGS[action.building].special)
        return SPECIAL_WORTH[action.building] * rounds * 0.7 * safety - cost;
      if (action.building === "mine") return sector.yield * RESOURCE * rounds * 0.9 * safety - cost;
      if (action.building === "portal") {
        const portals = view.sectors.filter((s) => s.owner === me && s.building === "portal");
        const reach = sector.ring === 1 ? 12 : sector.ring === 2 ? 9 : 1;
        return portals.length > 0 ? -1 : reach * safety * Math.min(1, rounds / 3) - cost * 0.6;
      }
      const after = withSector(view, sector.id, { building: "bastion", level: 1 });
      const saved = position(after, me) - before;
      const reserved = sector.terrain === "throne" ? 5 : -2;
      return saved * 1.5 + reserved - cost * 0.5;
    }
    case "improve": {
      const sector = view.sectors[action.sector];
      const { building } = sector;
      if (!building) return -1;
      const cost = BUILDINGS[building].cost * RESOURCE;
      const rounds = Math.min(roundsLeft(view), 4);
      const safety = 1 - risk(view, sector, me, sector.units);
      if (BUILDINGS[building].special)
        return SPECIAL_WORTH[building] * rounds * 0.7 * safety - cost;
      if (building === "mine") return sector.yield * RESOURCE * rounds * 0.9 * safety - cost;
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
      return (0.6 + strength) * 1.8 * rounds - UNITS[action.unit].training * RESOURCE * 0.8;
    }
    case "card":
      return cardValue(view, action.card, action.target ?? {}, before);
    case "offering":
      return Math.min(RULES.offeringCards, RULES.handLimit - player.hand.length) * CARD * 0.8;
    case "burn":
      return burnValue(view, action.card, action.gain);
    case "twist":
      return (
        spinValue(view, action.ring, action.spin, before) + FACTIONS.leviatan.twistSouls * RESOURCE
      );
    default:
      return 0;
  }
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
      return spinValue(view, target.ring ?? 1, target.steps ?? 1, before) - cost - CARD * 0.5;
    case "clock": {
      // Cambiar la rueda vale la diferencia entre el giro elegido y el anunciado.
      const chosen = spinValue(view, target.ring ?? 1, target.steps ?? 1, before);
      const announced = spinValue(view, view.wheel.ring, view.wheel.spin, before);
      return (chosen - announced) * 0.5 - cost - CARD * 0.5;
    }
    case "maelstrom": {
      const [throne, inner, middle, outer] = view.rotation;
      const rotation: GameView["rotation"] = [throne, inner + 1, middle - 1, outer + 1];
      return (position({ ...view, rotation }, me) - before) * 0.8 - cost - CARD * 0.5;
    }
    case "quake": {
      if (sector.owner === me || sector.owner === null || !sector.building) return -5;
      return (4 + SPECIAL_WORTH[sector.building]) * late - cost;
    }
    case "eruption": {
      const mined = sector.building === "mine" ? 1 + sector.level : 1;
      return mined * RESOURCE * Math.min(roundsLeft(view), 5) * 0.9 - cost;
    }
    case "defile": {
      // Vale por el Altar que se podrá levantar después.
      const ruins = { ...sector, terrain: "ruins" as const, yield: 1 };
      const altar = SPECIAL_WORTH.altar * Math.min(roundsLeft(view) - 1, 4) * 0.4;
      const safety = 1 - risk(view, sector, me, sector.units);
      return altar * safety + sectorValue(view, ruins) - sectorValue(view, sector) - cost;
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
  if (player.hand.length < RULES.handLimit) return -1;
  return 0.5 + (player[gain] < 4 ? 0.3 : 0) - CARDS[card].cost * 0.05;
}

function spinValue(view: GameView, ring: number, steps: number, before: number): number {
  const rotation = [...view.rotation] as GameView["rotation"];
  rotation[ring] += steps;
  return (position({ ...view, rotation }, view.viewer) - before) * 0.8;
}

function withSector(view: GameView, id: number, change: Partial<Sector>): GameView {
  return { ...view, sectors: view.sectors.map((s) => (s.id === id ? { ...s, ...change } : s)) };
}

function chooseBattleCard(view: GameView): Action {
  const { battle, viewer } = view;
  if (!battle) return { type: "endTurn" };
  const target = view.sectors[battle.to];
  const attacking = battle.attacker === viewer;
  const attack = baseStrength(view, "attack", battle.attacker, battle.units, target);
  const defense = defenseOf(view, target);
  const mine = attacking ? battle.units : target.units;
  const stake =
    sectorValue(view, target) +
    armyValue(weakest(mine, Math.ceil(countUnits(mine) / 2))) +
    (battle.defender === null ? 0 : DOMINION * RULES.battleDominion);
  const armies = { attack: battle.units, defense: target.units };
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
    const odds = attacking
      ? battleOdds(attack, defense, card, null, armies)
      : battleOdds(attack, defense, null, card, armies);
    const chance = attacking ? odds.win : 1 - odds.win;
    let extra = 0;
    if (card === "fodder")
      extra = (1 - chance) * armyValue(weakest(mine, Math.ceil(countUnits(mine) / 2)));
    if (card === "carnage")
      extra = chance * armyValue(weakest(rival, Math.floor(countUnits(rival) / 2))) * 0.8;
    if (card === "spoils") extra = chance * EFFECTS.spoilsSouls * RESOURCE;
    if (card === "silence") extra = Math.min(rivalCards, 4) * 0.02 * stake;
    const cost = card ? CARDS[card].cost * RESOURCE + CARD * 0.6 : 0;
    const value = chance * stake + extra - cost;
    if (value > bestValue) {
      best = action;
      bestValue = value;
    }
  }
  return best;
}
