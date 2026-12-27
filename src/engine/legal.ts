import { addUnits, areAdjacent, costOf, countUnits, neighbors, subsetsOf } from "./board.ts";
import {
  BUILDING_IDS,
  BUILDINGS,
  CARDS,
  EFFECTS,
  isBattleCard,
  isTurnCard,
  isUpgrade,
  RULES,
  UNIT_TYPES,
} from "./data.ts";
import type {
  Action,
  BuildingId,
  CardId,
  CardTarget,
  PlayerId,
  PublicState,
  Sector,
  Units,
} from "./types.ts";

/** Quién tiene que decidir ahora: el defensor durante su parte de una batalla o el jugador activo. */
export function decider(state: PublicState): PlayerId {
  const { battle } = state;
  if (battle?.step === "defender" && battle.defender !== null) return battle.defender;
  return state.active;
}

const isCount = (value: unknown) => Number.isInteger(value) && (value as number) >= 0;
const isArmy = (units: Units) =>
  UNIT_TYPES.every((type) => isCount(units?.[type])) && countUnits(units) > 0;
const covers = (have: Units, want: Units) => UNIT_TYPES.every((type) => have[type] >= want[type]);

export function recruitCost(state: PublicState, player: PlayerId, units: Units): number {
  const discount = state.players[player].upgrades.includes("gates") ? EFFECTS.gatesDiscount : 0;
  return costOf(units) - discount * (units.hound + units.colossus);
}

const canRecruitAt = (sector: Sector, player: PlayerId) =>
  sector.owner === player && (sector.terrain === "citadel" || sector.building === "portal");

export function buildingFits(sector: Sector, building: BuildingId): boolean {
  if (building === "mine") return sector.terrain === "souls" || sector.terrain === "brimstone";
  if (building === "altar") return sector.terrain === "ruins";
  return true;
}

function entryProblem(state: PublicState, target: Sector, units: Units): string | null {
  if (target.home !== null && target.home !== state.active)
    return "Las ciudadelas no se pueden invadir.";
  if (
    target.owner === state.active &&
    countUnits(target.units) + countUnits(units) > RULES.stackLimit
  )
    return `En un sector caben ${RULES.stackLimit} tropas.`;
  return null;
}

/** Si estas tropas llegan de un sector a otro en una sola marcha. */
export function canReach(state: PublicState, from: Sector, to: Sector, units: Units): boolean {
  if (areAdjacent(state, from, to)) return true;
  const player = state.players[state.active];
  const fast = player.upgrades.includes("wings")
    ? units.colossus === 0
    : units.imp === 0 && units.colossus === 0;
  return (
    fast &&
    from.id !== to.id &&
    neighbors(state, from).some(
      (middle) => middle.owner === state.active && areAdjacent(state, middle, to),
    )
  );
}

function targetProblem(state: PublicState, card: CardId, target: CardTarget = {}): string | null {
  const sector = state.sectors[target.sector ?? -1];
  const other = state.sectors[target.sector2 ?? -1];
  if (card === "gear" || card === "vortex") {
    const limit = card === "gear" ? EFFECTS.gearSteps : EFFECTS.vortexSteps;
    const steps = Math.abs(target.steps ?? 0);
    if (target.ring !== 1 && target.ring !== 2 && target.ring !== 3) return "Elige un anillo.";
    return Number.isInteger(steps) && steps >= 1 && steps <= limit ? null : "Elige cuánto gira.";
  }
  if (card === "quake") return sector?.building ? null : "Elige un sector con edificio.";
  if (card === "fault") {
    if (!sector || !other || sector.id === other.id) return "Elige dos sectores.";
    if (sector.ring !== other.ring) return "Los dos sectores tienen que ser del mismo anillo.";
    if (sector.home !== null || other.home !== null) return "Las ciudadelas no se mueven.";
  }
  if (card === "rift") {
    if (!sector || sector.owner !== state.active || countUnits(sector.units) === 0)
      return "Elige un ejército tuyo.";
    if (!other || other.id === sector.id || other.ring !== sector.ring)
      return "Elige otro sector del mismo anillo.";
    return entryProblem(state, other, sector.units);
  }
  return null;
}

/** Por qué no se puede hacer la acción, o `null` si es legal. */
export function whyNot(state: PublicState, action: Action): string | null {
  if (state.winner !== null) return "La partida ha terminado.";
  const player = state.players[decider(state)];

  if (state.battle) {
    if (action.type !== "battleCard") return "Hay una batalla sin resolver.";
    if (action.card === null) return null;
    if (!isBattleCard(action.card) || !player.hand.includes(action.card))
      return "No tienes esa carta de combate.";
    return player.souls >= CARDS[action.card].cost ? null : "Te faltan almas.";
  }

  const needsAction = () => (state.actionsLeft > 0 ? null : "No te quedan acciones.");

  switch (action.type) {
    case "march": {
      const from = state.sectors[action.from];
      const to = state.sectors[action.to];
      if (!from || !to) return "Ese sector no existe.";
      if (!isArmy(action.units)) return "Elige qué tropas marchan.";
      if (from.owner !== player.id || !covers(from.units, action.units))
        return "No tienes esas tropas ahí.";
      if (!canReach(state, from, to, action.units)) return "Está demasiado lejos.";
      return needsAction() ?? entryProblem(state, to, action.units);
    }
    case "recruit": {
      const sector = state.sectors[action.sector];
      if (!sector || !canRecruitAt(sector, player.id))
        return "Solo invocas en tu ciudadela o en un Portal tuyo.";
      if (!isArmy(action.units)) return "Elige qué tropas invocas.";
      if (countUnits(addUnits(sector.units, action.units)) > RULES.stackLimit)
        return `En un sector caben ${RULES.stackLimit} tropas.`;
      if (recruitCost(state, player.id, action.units) > player.souls) return "Te faltan almas.";
      return needsAction();
    }
    case "build": {
      const sector = state.sectors[action.sector];
      if (!sector || sector.owner !== player.id) return "Ese sector no es tuyo.";
      if (!Object.hasOwn(BUILDINGS, action.building)) return "Ese edificio no existe.";
      if (sector.terrain === "citadel") return "En la ciudadela no se construye.";
      if (sector.building) return "Ya hay un edificio.";
      if (!buildingFits(sector, action.building)) return "Ese edificio no va en este terreno.";
      if (BUILDINGS[action.building].cost > player.brimstone) return "Te falta azufre.";
      return needsAction();
    }
    case "card": {
      const { card } = action;
      if (!player.hand.includes(card)) return "No tienes esa carta.";
      if (isBattleCard(card)) return "Esa carta se juega durante una batalla.";
      if (isUpgrade(card) && player.upgrades.includes(card)) return "Ya tienes esa mejora.";
      const spec = CARDS[card];
      if (player[spec.resource] < spec.cost)
        return spec.resource === "souls" ? "Te faltan almas." : "Te falta azufre.";
      if (!isTurnCard(card)) {
        const problem = needsAction();
        if (problem) return problem;
      }
      return targetProblem(state, card, action.target);
    }
    case "offering":
      return needsAction();
    case "burn":
      if (action.gain !== "souls" && action.gain !== "brimstone") return "Elige almas o azufre.";
      return player.hand.includes(action.card) ? null : "No tienes esa carta.";
    case "twist":
      if (player.faction !== "leviatan") return "Solo Leviatán gira anillos sin carta.";
      if (state.passiveUsed) return "Ya has girado un anillo este turno.";
      if (![1, 2, 3].includes(action.ring) || Math.abs(action.spin) !== 1)
        return "Elige un anillo.";
      return null;
    case "endTurn":
      return null;
    default:
      return "No hay ninguna batalla.";
  }
}

const SPIN_RINGS = [1, 2, 3] as const;
const SPINS = [1, -1] as const;

function cardTargets(state: PublicState, card: CardId): (CardTarget | undefined)[] {
  const { sectors } = state;
  switch (card) {
    case "gear":
      return SPIN_RINGS.flatMap((ring) => SPINS.map((steps) => ({ ring, steps })));
    case "vortex":
      return SPIN_RINGS.flatMap((ring) => [-3, -2, -1, 1, 2, 3].map((steps) => ({ ring, steps })));
    case "quake":
      return sectors.filter((s) => s.building).map((s) => ({ sector: s.id }));
    case "fault":
      return sectors.flatMap((a) =>
        sectors
          .filter((b) => b.id > a.id && b.ring === a.ring)
          .map((b) => ({ sector: a.id, sector2: b.id })),
      );
    case "rift":
      return sectors
        .filter((a) => a.owner === state.active && countUnits(a.units) > 0)
        .flatMap((a) =>
          sectors.filter((b) => b.ring === a.ring).map((b) => ({ sector: a.id, sector2: b.id })),
        );
    default:
      return [undefined];
  }
}

/** Todas las acciones legales de quien tiene que decidir. */
export function legalActions(state: PublicState): Action[] {
  const player = state.players[decider(state)];
  const hand = [...new Set(player.hand)].filter((card): card is CardId => card !== null);
  const options: Action[] = [];

  if (state.battle) {
    options.push({ type: "battleCard", card: null });
    for (const card of hand) if (isBattleCard(card)) options.push({ type: "battleCard", card });
    return options.filter((action) => whyNot(state, action) === null);
  }

  options.push({ type: "endTurn" });
  for (const card of hand) {
    options.push({ type: "burn", card, gain: "souls" });
    options.push({ type: "burn", card, gain: "brimstone" });
    for (const target of cardTargets(state, card)) options.push({ type: "card", card, target });
  }
  for (const ring of SPIN_RINGS)
    for (const spin of SPINS) options.push({ type: "twist", ring, spin });

  if (state.actionsLeft > 0) {
    options.push({ type: "offering" });
    for (const sector of state.sectors) {
      if (sector.owner !== player.id) continue;
      for (const building of BUILDING_IDS)
        options.push({ type: "build", sector: sector.id, building });
      if (canRecruitAt(sector, player.id)) {
        const room = RULES.stackLimit - countUnits(sector.units);
        for (const units of subsetsOf({ imp: room, hound: room, colossus: room }, room))
          options.push({ type: "recruit", sector: sector.id, units });
      }
      if (countUnits(sector.units) > 0) {
        const subsets = subsetsOf(sector.units);
        for (const to of state.sectors)
          for (const units of subsets)
            options.push({ type: "march", from: sector.id, to: to.id, units });
      }
    }
  }
  return options.filter((action) => whyNot(state, action) === null);
}

/** Sectores a los que pueden marchar estas tropas. */
export const marchTargets = (state: PublicState, from: number, units: Units): number[] =>
  state.sectors
    .filter((to) => whyNot(state, { type: "march", from, to: to.id, units }) === null)
    .map((to) => to.id);
