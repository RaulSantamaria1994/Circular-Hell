import {
  type Action,
  addUnits,
  areAdjacent,
  BUILDING_IDS,
  BUILDINGS,
  type BuildingId,
  type CardId,
  type CardTarget,
  cardPrice,
  claimLimit,
  costOf,
  countUnits,
  EFFECTS,
  type Effect,
  ELITE_LEVEL,
  FACTIONS,
  type GameView,
  hasTech,
  inTruce,
  isDefended,
  isEclipsed,
  isSameSpin,
  isWheelHeld,
  leadingSpin,
  legalActions,
  levelsOf,
  MISSION_IDS,
  MISSIONS,
  type MissionId,
  missionProgress,
  neighbors,
  nextHarvest,
  noUnits,
  type Player,
  type PlayerId,
  pickerOf,
  RULES,
  recruitCost,
  type Sector,
  SIN_IDS,
  SINS,
  type SinId,
  type SpinRing,
  spinsOf,
  subtractUnits,
  type TechBranch,
  turnActions,
  UNIT_TYPES,
  UNITS,
  type Units,
  WHEEL_FACES,
  type WheelFace,
  yieldOf,
} from "../engine/index.ts";
import { clashAt, forecast, HIDDEN_GUARDIAN } from "./forecast.ts";
import { overlooks, type Skill } from "./skill.ts";
import { chooseTactic } from "./tactics.ts";

/** La IA mide todo en puntos: un Dominio vale 10. */
const DOMINION = 10;
const RESOURCE = 1.3;
const CARD = 4.5;
/** Lo que se pierde al gastar una carta que podría servir mejor después. */
const SPENT = CARD * 0.5;
/** Lo que vale una acción de más si queda con qué aprovecharla. */
const ACTION = 3;
/** Lo más que vale ahorrarse una acción que también se podría pagar. */
const SPARE = 7;
/** Lo que vale tener una tropa más, sin contar dónde está. */
const TROOP = 4.8;
/** Parte de lo que mejora un giro que se cuenta al pujar por él: otro puede pujar más. */
const BID = 0.6;
/** Una acción que vale menos que esto no compensa gastarla. */
const MIN_ACTION_VALUE = 0.4;

/** Elige una acción legal para el jugador de la vista, entre las que su nivel le deja ver. */
export function chooseAction(view: GameView, skill: Skill = "hard"): Action {
  if (pickerOf(view) !== null) return chooseSin(view, skill);
  if (view.battle) return chooseTactic(view, skill, stakes(view));
  const before = position(view, view.viewer);
  const hope = missionHope(view);
  const options = legalActions(view).filter((action) => !overlooks(view, action, skill));
  let best: Action | null = null;
  let bestValue = MIN_ACTION_VALUE;
  for (const action of options) {
    if (["endTurn", "claim", "bid"].includes(action.type)) continue;
    const value =
      action.type === "borrow"
        ? borrowValue(view, action.sin, before, hope)
        : actionValue(view, action, before) + missionValue(view, action, hope);
    if (value > bestValue) {
      best = action;
      bestValue = value;
    }
  }
  const next = chooseBid(view, options, before, bestValue) ?? best;
  if (next) return next;
  // Las misiones se cumplen al final: durante el turno puede aparecer una mejor.
  const claims = options.filter((action) => action.type === "claim");
  claims.sort((a, b) => MISSIONS[b.mission].dominion - MISSIONS[a.mission].dominion);
  return claims[0] ?? { type: "endTurn" };
}

/** Las almas justas para que gane un giro mejor, si eso vale más que `floor`, lo mejor que hay que hacer. */
function chooseBid(
  view: GameView,
  options: Action[],
  before: number,
  floor: number,
): Action | null {
  const now = leadingSpin(view);
  const worth = ({ ring, spin }: WheelFace) =>
    isWheelHeld(view, { ring, spin }) ? 0 : spinValue(view, [[ring, spin]], before);
  const wins = (bid: WheelFace & { souls: number }) =>
    isSameSpin(
      leadingSpin({ ...view, bids: [...view.bids, { ...bid, player: view.viewer }] }),
      bid,
    );
  const current = worth(now);
  let best: Action | null = null;
  let bestValue = floor;
  for (const face of WHEEL_FACES) {
    if (isSameSpin(face, now)) continue;
    // Van de menos a más almas: la primera que gana es la más barata.
    const bid = options.find((o) => o.type === "bid" && isSameSpin(o, face) && wins(o));
    if (bid?.type !== "bid") continue;
    const value = (worth(face) - current) * BID - bid.souls * RESOURCE;
    if (value > bestValue) {
      best = bid;
      bestValue = value;
    }
  }
  return best;
}

/** Lo que vale para quien mira tener este pecado en un turno con este tablero. */
function sinValue(view: GameView, sin: SinId, before: number, hope: number): number {
  const { frees, brimstone = 0, cards = 0, claims = 0 } = SINS[sin];
  const me = view.players[view.viewer];
  if (frees) {
    // Lo que da la mejor acción que ahorra, con un tope: sin el pecado también se podría hacer.
    const ready = { ...view, actionsLeft: 0, boons: [...view.boons, sin] };
    const values = legalActions(ready)
      .filter((action) => frees.includes(action.type))
      .map((action) => actionValue(view, action, before) + missionValue(view, action, hope));
    const cap = view.actionsLeft > 0 ? SPARE : Number.POSITIVE_INFINITY;
    return Math.min(cap, Math.max(0, ...values));
  }
  if (claims > 0) return missionHope({ ...view, boons: [...view.boons, sin] }) - hope;
  const drawn = Math.min(cards, RULES.handLimit - me.hand.length);
  const rich = withMe(view, { brimstone: me.brimstone + brimstone });
  return brimstone * RESOURCE + missionHope(rich) - hope + drawn * CARD * 0.8;
}

/** Elige pecado imaginando que ya es su turno. */
function chooseSin(view: GameView, skill: Skill): Action {
  const me = view.viewer;
  const { souls, brimstone } = nextHarvest(view, me);
  const player = view.players[me];
  const turn = {
    ...withMe(view, { souls: player.souls + souls, brimstone: player.brimstone + brimstone }),
    active: me,
    actionsLeft: turnActions(view, me),
    // Como si ya hubieran elegido todos.
    sins: { ...view.sins },
  };
  for (const { id } of view.players) turn.sins[SIN_IDS[id]] = { by: id, souls: 0 };
  const before = position(turn, me);
  const hope = missionHope(turn);
  const picks = legalActions(view).filter((action) => action.type === "pick");
  const seen = picks.filter((action) => !overlooks(view, action, skill));
  const worth = (sin: SinId) => sinValue(turn, sin, before, hope) + view.sins[sin].souls * RESOURCE;
  return (seen.length > 0 ? seen : picks)
    .map((action) => ({ action, value: worth(action.sin) }))
    .reduce((a, b) => (b.value > a.value ? b : a)).action;
}

/** Lo que vale usar el pecado de un rival, que se queda con el pago. */
function borrowValue(view: GameView, sin: SinId, before: number, hope: number): number {
  // Un pecado que ahorra una acción solo hace falta cuando ya no quedan.
  if (SINS[sin].frees && view.actionsLeft > 0) return 0;
  const { souls } = view.players[view.viewer];
  const paid = withMe(view, { souls: souls - RULES.sinPrice });
  return sinValue(paid, sin, before, hope) - RULES.sinPrice * RESOURCE * 1.2;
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
  let claims = claimLimit(view) - view.claims;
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
      if (building === "mine" && !isEclipsed(view, sector))
        left[sector.terrain === "souls" ? "souls" : "brimstone"] += RULES.mineYield;
      const change = { building, level: sector.level + 1 };
      return gain(withSector(withMe(view, left), sector.id, change));
    }
    case "research": {
      const level = player.tech[action.branch];
      const brimstone = player.brimstone - RULES.techCost[level];
      return gain(
        withMe(view, { brimstone, tech: { ...player.tech, [action.branch]: level + 1 } }),
      );
    }
    case "buy": {
      const { souls, brimstone } = cardPrice(player.faction);
      const left = { souls: player.souls - souls, brimstone: player.brimstone - brimstone };
      return gain(withMe(view, left));
    }
    case "swap": {
      // Puede salir cualquiera de las que no están a la vista, también las ya usadas.
      const seen = new Set([...player.missions, ...view.missions]);
      const unseen = MISSION_IDS.filter((id) => !seen.has(id));
      const kept = player.missions.filter((id) => id !== action.mission);
      const total = unseen.reduce(
        (sum, id) => sum + gain(withMe(view, { missions: [...kept, id] })),
        0,
      );
      return total / unseen.length;
    }
    case "twist":
      return gain(spun(view, [[action.ring, action.spin]]));
    case "card": {
      const { card, target } = action;
      const value = gain(afterCard(view, card, target));
      const from = view.sectors[target.sector ?? 0];
      const to = view.sectors[target.sector2 ?? 0];
      if (card !== "rift" || to.owner === me) return value;
      const win = winChance(view, from.units, to, me);
      return win * value + (1 - win) * gain(playedCard(view));
    }
    default:
      return 0;
  }
}

/** El turno propio con una carta jugada más, sin su efecto. */
const playedCard = (view: GameView): GameView => ({
  ...view,
  feats: { ...view.feats, cards: view.feats.cards + 1 },
});

const withEffect = (view: GameView, effect: Effect): GameView => ({
  ...view,
  effects: [...view.effects, effect],
});

/** El tablero con dos sectores de anillos distintos cambiados de sitio. */
function exchanged(view: GameView, a: Sector, b: Sector): GameView {
  const moved = withSector(view, a.id, { ring: b.ring, index: b.index });
  return withSector(moved, b.id, { ring: a.ring, index: a.index });
}

/** El tablero después de una carta, en lo que cambia para las misiones propias. */
function afterCard(view: GameView, card: CardId, target: CardTarget): GameView {
  const me = view.viewer;
  const next = playedCard(view);
  const sector = view.sectors[target.sector ?? 0];
  const other = view.sectors[target.sector2 ?? 0];
  switch (card) {
    case "gear":
    case "vortex":
    case "surge":
    case "maelstrom":
      return spun(next, spinsOf(view, card, target.ring ?? 1, target.steps ?? 1));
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
    case "exchange":
      return exchanged(next, sector, other);
    case "chain":
    case "bridge":
      return withEffect(next, { player: me, card, sectors: [sector.id, other.id] });
    case "edict":
      return { ...next, missions: next.missions.filter((id) => id !== target.mission) };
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
      kills: feats.kills + (fought ? countUnits(target.units) : 0),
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

/** Riesgo de perder un sector propio con la guarnición indicada. */
function risk(view: GameView, sector: Sector, me: PlayerId, units: Units): number {
  if (sector.home === me || inTruce(view, sector)) return 0;
  const threats = view.sectors.filter(
    (s) =>
      s.owner !== null && s.owner !== me && countUnits(s.units) > 0 && areAdjacent(view, s, sector),
  );
  if (threats.length === 0) return 0;
  if (countUnits(units) === 0 && sector.building !== "bastion") return 0.7;
  const guarded = { ...sector, owner: me, units, guardian: 0 };
  const odds = threats.map(
    (s) => forecast(clashAt(view, s.owner as PlayerId, s.units, guarded)).win,
  );
  return 0.7 * Math.max(...odds);
}

/** Si entrar en un sector ajeno provoca una batalla, contando con que uno oculto tenga guardián. */
const isGuarded = (target: Sector, me: PlayerId) =>
  target.revealed ? isDefended(target, me) : HIDDEN_GUARDIAN[target.ring] > 0;

/** Probabilidad de quedarse un sector ajeno al entrar en él. */
const winChance = (view: GameView, units: Units, target: Sector, me: PlayerId): number =>
  isGuarded(target, me) ? forecast(clashAt(view, me, units, target)).win : 1;

/** Lo que vale para quien elige táctica el sector por el que se pelea, contado en tropas. */
function stakes(view: GameView): number {
  const { battle, viewer } = view;
  if (!battle) return 0;
  const target = view.sectors[battle.to];
  const soldier = armyValue({ ...noUnits(), imp: 1 });
  const mission =
    viewer === view.active
      ? missionHope(conquer(view, target, battle.units)) - missionHope(view)
      : missionHope(withMe(view, { stands: view.players[viewer].stands + 1 })) - missionHope(view);
  return (sectorValue(view, target) + Math.max(0, mission)) / soldier;
}

/** Lo que valen las cartas del Coliseo al vencer a otro demonio: las que caben en la mano. */
function arenaSpoils(view: GameView, me: PlayerId): number {
  const room = RULES.handLimit - view.players[me].hand.length;
  return Math.min(levelsOf(view, me, "arena") * RULES.arenaCards, room) * CARD * 0.8;
}

/** Valor esperado de que un ejército entre en un sector ajeno, sin contar lo que deja atrás. */
function assault(view: GameView, units: Units, target: Sector, me: PlayerId): number {
  const prize = sectorValue(view, target);
  const denial = target.owner === null ? 0 : sectorValue(view, target) * 0.35;
  if (!isGuarded(target, me)) return (prize + denial) * (1 - risk(view, target, me, units));
  const { win, lost } = forecast(clashAt(view, me, units, target));
  const { faction } = view.players[me];
  const soldier = armyValue({ ...noUnits(), imp: 1 });
  const { soulsPerOwnDeath, soulsPerBattle } = FACTIONS.belcebu;
  const devoured =
    faction === "belcebu" ? Math.min(lost.attack * soulsPerOwnDeath, soulsPerBattle) * RESOURCE : 0;
  const leader = Math.max(...view.players.filter((p) => p.id !== me).map((p) => p.dominion));
  const spite = target.owner !== null && view.players[target.owner].dominion === leader ? 2 : 0;
  const won =
    (prize + denial) * (1 - risk(view, target, me, units)) +
    (target.owner === null ? 0 : arenaSpoils(view, me)) +
    spite +
    (faction === "baal" ? FACTIONS.baal.plunder * RESOURCE : 0);
  return (
    win * won + lost.defense * soldier * 0.7 + devoured - lost.attack * soldier - (1 - win) * 2
  );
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
      if (target.owner === me || target.home !== null || inTruce(view, target)) continue;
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
        (countUnits(action.units) * TROOP * urgency +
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
      if (action.building === "mine") return mineValue(view, sector, rounds) * safety - cost;
      if (action.building === "portal") {
        const portals = view.sectors.filter((s) => s.owner === me && s.building === "portal");
        const reach = sector.ring === 1 ? 14 : sector.ring === 2 ? 11 : 1;
        return portals.length > 0 ? -1 : reach * safety * Math.min(1, rounds / 3) - cost * 0.6;
      }
      const after = withSector(view, sector.id, { building: "bastion", level: 1 });
      // Lo que evita perder en una ronda se repite mientras dura, si no lo conquistan.
      const saved = position(after, me) - before;
      const reserved = sector.terrain === "throne" ? 5 : -1;
      return saved * 1.5 * rounds + reserved - cost * 0.5;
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
      if (building === "mine") return mineValue(view, sector, rounds) * safety - cost;
      if (building === "portal") return 2 * rounds * safety - cost;
      const after = withSector(view, sector.id, { level: 2 });
      return (position(after, me) - before) * 1.5 * rounds - cost * 0.5;
    }
    case "research":
      return researchValue(view, action.branch);
    case "card":
      return cardValue(view, action.card, action.target, before);
    case "buy": {
      // Con cartas sin jugar, otra vale menos: cada una gasta una acción.
      const use = Math.min(1, roundsLeft(view) / 2) * (player.hand.length > 2 ? 0.6 : 1);
      const { souls, brimstone } = cardPrice(player.faction);
      return CARD * use - (souls + brimstone) * RESOURCE * 0.8;
    }
    case "twist":
      return (
        spinValue(view, [[action.ring, action.spin]], before) +
        FACTIONS.leviatan.twistSouls * RESOURCE
      );
    default:
      return 0;
  }
}

/** Lo que da un nivel de Mina en estas rondas. Con un Eclipse encima, la primera se pierde. */
const mineValue = (view: GameView, sector: Sector, rounds: number) =>
  RULES.mineYield * RESOURCE * 0.83 * (rounds - (isEclipsed(view, sector) ? 1 : 0));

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
  if (level === ELITE_LEVEL) {
    const troops = view.sectors
      .filter((s) => s.owner === me)
      .reduce((sum, { units }) => {
        const better = UNIT_TYPES.filter((type) => UNITS[type].elite === branch);
        return sum + better.reduce((count, type) => count + units[type], 0);
      }, 0);
    perRound += 0.7 * (1 + troops);
  }
  // El nivel III deja hacer algo sin gastar acción.
  if (level === 3) perRound += 4;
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
  const late = Math.min(1, roundsLeft(view) / 3);
  const sector = view.sectors[target.sector ?? 0];
  const other = view.sectors[target.sector2 ?? 0];
  switch (card) {
    case "gear":
    case "vortex":
    case "surge":
    case "maelstrom": {
      const spins = spinsOf(view, card, target.ring ?? 1, target.steps ?? 1);
      const refund = card === "surge" ? EFFECTS.surgeActions * ACTION : 0;
      return spinValue(view, spins, before) + refund - SPENT;
    }
    case "clock": {
      // Vale lo que cambia el giro que va ganando: nada, si gana con almas y no por anunciado.
      const wheel: WheelFace = { ring: target.ring ?? 1, spin: (target.steps ?? 1) > 0 ? 1 : -1 };
      const [now, after] = [view, { ...view, wheel }].map(leadingSpin);
      const change =
        spinValue(view, [[after.ring, after.spin]], before) -
        spinValue(view, [[now.ring, now.spin]], before);
      const room = RULES.handLimit - view.players[me].hand.length + 1;
      // Robar una carta solo repone la que se gasta.
      const drawn = Math.min(EFFECTS.clockCards, room);
      return change * 0.5 + (drawn - 1) * SPENT;
    }
    case "quake": {
      if (sector.owner === me || sector.owner === null || !sector.building) return -5;
      return (4 + SPECIAL_WORTH[sector.building]) * late - SPENT;
    }
    case "eruption":
      return RESOURCE * Math.min(roundsLeft(view), 5) * 0.9 - SPENT;
    case "defile": {
      // Vale por el Altar que se podrá levantar después.
      const ruins = { ...sector, terrain: "ruins" as const, yield: 1 };
      const altar = SPECIAL_WORTH.altar * Math.min(roundsLeft(view) - 1, 4) * 0.4;
      const safety = 1 - risk(view, sector, me, sector.units);
      const ready = hasTech(view.players[me], BUILDINGS.altar.tech) ? 1 : 0.4;
      return altar * safety * ready + sectorValue(view, ruins) - sectorValue(view, sector) - SPENT;
    }
    case "awaken": {
      if (sector.owner === null || sector.owner === me) return -5;
      const leader = Math.max(...view.players.map((p) => p.dominion));
      const spite = view.players[sector.owner].dominion === leader ? 2 : 0;
      return sectorValue(view, sector) * 0.6 + spite - SPENT;
    }
    case "fault": {
      const swapped = withSector(withSector(view, sector.id, { index: other.index }), other.id, {
        index: sector.index,
      });
      return (position(swapped, me) - before) * 0.8 - SPENT;
    }
    case "exchange":
      return (position(exchanged(view, sector, other), me) - before) * 0.8 - SPENT;
    case "rift":
      return marchValue(view, sector.id, other.id, sector.units, before) - SPENT;
    case "chain":
    case "bridge":
      return passing(view, { player: me, card, sectors: [sector.id, other.id] }, before) - SPENT;
    case "truce":
      return passing(view, { player: me, card, sector: sector.id }, before) - SPENT;
    case "anchor": {
      // Solo se sabe qué anillo va a girar con la rueda.
      const { ring, spin } = leadingSpin(view);
      const held = ring === target.ring ? -spinValue(view, [[ring, spin]], before) * 0.5 : 0;
      return held - SPENT;
    }
    case "eclipse": {
      const dark = view.sectors.filter(
        (s) =>
          s.ring === target.ring && s.terrain === "souls" && s.owner !== null && s.owner !== me,
      );
      return dark.reduce((sum, s) => sum + yieldOf(s), 0) * RESOURCE * 0.5 - SPENT;
    }
    case "edict": {
      const { mission } = target;
      if (!mission) return -5;
      const { dominion, target: goal } = MISSIONS[mission];
      const rivals = view.players.filter((p) => p.id !== me);
      const closest = Math.max(...rivals.map((p) => missionProgress(view, p.id, mission) / goal));
      return Math.min(1, closest) ** 3 * dominion * DOMINION * 0.35 - SPENT;
    }
  }
}

/** Lo que mejora la posición un efecto que dura hasta el próximo turno. */
const passing = (view: GameView, effect: Effect, before: number) =>
  (position(withEffect(view, effect), view.viewer) - before) * 0.8;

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
