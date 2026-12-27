import {
  type Action,
  areAdjacent,
  BUILDINGS,
  baseStrength,
  battleOdds,
  CARDS,
  type CardId,
  type CardTarget,
  cardStrength,
  costOf,
  countUnits,
  damageOf,
  EFFECTS,
  FACTIONS,
  type GameView,
  isDefended,
  legalActions,
  neighbors,
  type PlayerId,
  RULES,
  recruitCost,
  type Sector,
  subtractUnits,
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

/** Lo que vale poseer un sector lo que queda de partida. */
function sectorValue(view: GameView, sector: Sector, me: PlayerId): number {
  const rounds = Math.min(roundsLeft(view), 3.5);
  const { upgrades } = view.players[me];
  let perRound = 0;
  if (sector.terrain === "throne") perRound += RULES.throneDominion * DOMINION * 0.6;
  if (sector.terrain === "ruins") perRound += CARD * sector.yield + 1;
  if (sector.terrain === null) perRound += 2.5 + (3 - sector.ring);
  if (sector.terrain === "souls" || sector.terrain === "brimstone") {
    const extra = sector.building === "mine" ? sector.yield : 0;
    const veins = sector.building === "mine" && upgrades.includes("veins") ? EFFECTS.veins : 0;
    perRound += (sector.yield + extra + veins) * RESOURCE;
  }
  if (sector.building === "altar") perRound += DOMINION * RULES.altarDominion;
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
  const prize = sectorValue(view, target, me);
  const denial = target.owner === null ? 0 : sectorValue(view, target, target.owner) * 0.35;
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
    (target.owner === null ? 0 : DOMINION * RULES.battleDominion) +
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
    value -= risk(view, sector, me, sector.units) * sectorValue(view, sector, me);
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
      const cost = recruitCost(view, me, action.units);
      const after = withSector(view, sector.id, {
        units: {
          imp: sector.units.imp + action.units.imp,
          hound: sector.units.hound + action.units.hound,
          colossus: sector.units.colossus + action.units.colossus,
        },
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
      if (action.building === "altar")
        return DOMINION * RULES.altarDominion * rounds * 0.7 * safety - cost;
      if (action.building === "mine") {
        const veins = player.upgrades.includes("veins") ? EFFECTS.veins : 0;
        return (sector.yield + veins) * RESOURCE * rounds * 0.9 * safety - cost;
      }
      if (action.building === "portal") {
        const portals = view.sectors.filter((s) => s.owner === me && s.building === "portal");
        const reach = sector.ring === 1 ? 12 : sector.ring === 2 ? 9 : 1;
        return portals.length > 0 ? -1 : reach * safety * Math.min(1, rounds / 3) - cost * 0.6;
      }
      const after = withSector(view, sector.id, { building: "bastion" });
      const saved = position(after, me) - before;
      const reserved = sector.terrain === "throne" ? 5 : -2;
      return saved * 1.5 + reserved - cost * 0.5;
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
      units: {
        imp: to.units.imp + units.imp,
        hound: to.units.hound + units.hound,
        colossus: to.units.colossus + units.colossus,
      },
    });
    const inward = (from.ring - to.ring) * 0.4;
    return (position(arrived, me) - before) * 0.7 + inward - 0.6;
  }
  const exposed =
    (risk(view, from, me, left) - risk(view, from, me, from.units)) * sectorValue(view, from, me);
  return assault(view, units, to, me) - Math.max(0, exposed) - countUnits(units) * 0.15;
}

function cardValue(view: GameView, card: CardId, target: CardTarget, before: number): number {
  const me = view.viewer;
  const spec = CARDS[card];
  const cost = spec.cost * RESOURCE * 0.7;
  if (spec.kind === "upgrade") {
    const mines = view.sectors.filter((s) => s.owner === me && s.building === "mine").length;
    const altars = view.sectors.filter((s) => s.owner === me && s.building === "altar").length;
    const effect = card === "veins" ? mines * 2.5 : card === "blood" ? altars * 5 : 3;
    return DOMINION * RULES.upgradeDominion + effect * Math.min(1, roundsLeft(view) / 3) - cost;
  }
  if (card === "tithe") return 5;
  if (card === "frenzy") {
    const { souls, brimstone } = view.players[me];
    return view.actionsLeft === 0 && souls + brimstone >= 5 ? 4 : 0;
  }
  if (card === "gear" || card === "vortex")
    return spinValue(view, target.ring ?? 1, target.steps ?? 1, before) - cost - CARD * 0.5;
  const sector = view.sectors[target.sector ?? 0];
  if (card === "quake") {
    if (sector.owner === me || sector.owner === null) return -5;
    const harm = sector.building === "altar" ? 12 : 5;
    return harm * Math.min(1, roundsLeft(view) / 3) - cost;
  }
  const other = view.sectors[target.sector2 ?? 0];
  if (card === "fault") {
    const swapped = withSector(withSector(view, sector.id, { index: other.index }), other.id, {
      index: sector.index,
    });
    return (position(swapped, me) - before) * 0.8 - cost - CARD * 0.5;
  }
  return marchValue(view, sector.id, other.id, sector.units, before) - cost - CARD * 0.5;
}

/** Quemar compensa con la mano llena o con una carta que no se va a poder jugar. */
function burnValue(view: GameView, card: CardId, gain: "souls" | "brimstone"): number {
  const player = view.players[view.viewer];
  const useless = CARDS[card].kind === "upgrade" && player.upgrades.some((id) => id === card);
  const full = player.hand.length >= RULES.handLimit;
  if (!useless && !full) return -1;
  return 0.5 + (player[gain] < 4 ? 0.3 : 0) + (useless ? 0.3 : 0) - CARDS[card].cost * 0.05;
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
    sectorValue(view, target, viewer) +
    armyValue(weakest(mine, Math.ceil(countUnits(mine) / 2))) +
    (battle.defender === null ? 0 : DOMINION * RULES.battleDominion);
  let best: Action = { type: "battleCard", card: null };
  let bestValue = Number.NEGATIVE_INFINITY;
  for (const action of legalActions(view)) {
    if (action.type !== "battleCard") continue;
    const { card } = action;
    const odds = attacking
      ? battleOdds(attack, defense, card, null)
      : battleOdds(attack, defense, null, card);
    const chance = attacking ? odds.win : 1 - odds.win;
    const saved =
      card === "fodder"
        ? (1 - chance) * armyValue(weakest(mine, Math.ceil(countUnits(mine) / 2)))
        : 0;
    const cost = card ? CARDS[card].cost * RESOURCE + CARD * 0.6 + cardStrength(card) * 0.05 : 0;
    const value = chance * stake + saved - cost;
    if (value > bestValue) {
      best = action;
      bestValue = value;
    }
  }
  return best;
}
