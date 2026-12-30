import {
  addUnits,
  areAdjacent,
  type Board,
  costOf,
  countUnits,
  isAnchored,
  isSameSpin,
  neighbors,
  noUnits,
  onlyHas,
  subsetsOf,
  WHEEL_FACES,
} from "./board.ts";
import {
  BUILDING_IDS,
  BUILDINGS,
  CARDS,
  cardPrice,
  RULES,
  SIN_IDS,
  SINS,
  spinLimit,
  TECH_BRANCHES,
  UNIT_TYPES,
} from "./data.ts";
import { claimLimit, hasTech, missionDone } from "./missions.ts";
import type {
  Action,
  Battle,
  BuildingId,
  CardId,
  CardTarget,
  PlayerId,
  PublicState,
  Sector,
  SinId,
  SpinRing,
  TacticId,
  Units,
} from "./types.ts";

/**
 * A quién le toca elegir pecado, o `null` si ya han elegido todos: primero quien tiene menos Dominio
 * y, si empatan, quien juega más tarde.
 */
export function pickerOf({
  players,
  sins,
}: Pick<PublicState, "players" | "sins">): PlayerId | null {
  const taken = SIN_IDS.map((sin) => sins[sin].by);
  const waiting = players.filter((player) => !taken.includes(player.id));
  if (waiting.length === 0) return null;
  return waiting.reduce((a, b) => (b.dominion <= a.dominion ? b : a)).id;
}

/** El pecado que ha elegido un jugador en esta ronda. */
export const sinOf = ({ sins }: Pick<PublicState, "sins">, player: PlayerId): SinId | null =>
  SIN_IDS.find((sin) => sins[sin].by === player) ?? null;

/**
 * Quién tiene que decidir ahora. Antes de los turnos, quien elige pecado. En una batalla, primero
 * quien ataca y después quien defiende.
 */
export function decider(state: PublicState): PlayerId {
  const { active, battle, sectors } = state;
  const picker = pickerOf(state);
  if (picker !== null) return picker;
  if (!battle || battle.orders.attack.length === 0) return active;
  return sectors[battle.to].owner ?? active;
}

/** Las rondas de esta batalla para las que alguien puede elegir táctica todavía. */
export const roundsToPlan = ({ guards, rounds }: Battle) =>
  (guards > 0 ? 1 : RULES.battleRounds) - rounds.length;

const isCount = (value: unknown) => Number.isInteger(value) && (value as number) >= 0;
const isArmy = (units: Units) =>
  UNIT_TYPES.every((type) => isCount(units?.[type])) && countUnits(units) > 0;
const covers = (have: Units, want: Units) => UNIT_TYPES.every((type) => have[type] >= want[type]);

export function recruitCost(sector: Sector, units: Units): number {
  const discount = sector.building === "portal" && sector.level > 1 ? RULES.portalDiscount : 0;
  return costOf(units) - discount * countUnits(units);
}

const canRecruitAt = (sector: Sector, player: PlayerId) =>
  sector.owner === player && (sector.terrain === "citadel" || sector.building === "portal");

export function buildingFits(sector: Sector, building: BuildingId): boolean {
  const { terrains } = BUILDINGS[building];
  return sector.terrain !== null && (terrains === null || terrains.includes(sector.terrain));
}

function entryProblem(state: PublicState, target: Sector, units: Units): string | null {
  if (target.home !== null && target.home !== state.active)
    return "Las ciudadelas no se pueden invadir.";
  if (
    target.owner === state.active &&
    countUnits(target.units) + countUnits(units) > RULES.stackLimit
  )
    return `En un sector caben ${RULES.stackLimit} tropas.`;
  if (target.owner !== state.active && inTruce(state, target))
    return "Hay una Tregua en ese sector.";
  return null;
}

/** Si una Tregua protege un sector. */
export const inTruce = (state: Pick<Board, "effects">, sector: Sector) =>
  state.effects.some((effect) => effect.card === "truce" && effect.sector === sector.id);

/** Si estas tropas llegan de un sector a otro en una sola marcha. */
export function canReach(state: PublicState, from: Sector, to: Sector, units: Units): boolean {
  if (areAdjacent(state, from, to)) return true;
  if (from.id === to.id) return false;
  if (!onlyHas(units, "hound")) return false;
  return neighbors(state, from).some(
    (middle) => middle.owner === state.active && areAdjacent(state, middle, to),
  );
}

/** Si quien juega ya tiene esta carta en curso en el mismo sitio: otra igual no añadiría nada. */
export const isRepeated = (state: PublicState, card: CardId, target: CardTarget) =>
  state.effects.some((effect) => {
    if (effect.card !== card || effect.player !== state.active) return false;
    if ("ring" in effect) return effect.ring === target.ring;
    if ("sector" in effect) return effect.sector === target.sector;
    return effect.sectors.every((id) => id === target.sector || id === target.sector2);
  });

const isMineral = (sector: Sector) => sector.terrain === "souls" || sector.terrain === "brimstone";

function targetProblem(state: PublicState, card: CardId, target: CardTarget): string | null {
  if (isRepeated(state, card, target)) return "Esa carta ya hace efecto ahí.";
  const sector = state.sectors[target.sector ?? -1];
  const other = state.sectors[target.sector2 ?? -1];
  if (CARDS[card].aim === "sense")
    return Math.abs(target.steps ?? 0) === 1 ? null : "Elige hacia dónde giran.";
  if (CARDS[card].aim === "mission")
    return target.mission && state.missions.includes(target.mission)
      ? null
      : "Elige una misión pública.";
  const { ring } = target;
  if (CARDS[card].aim === "spin" || CARDS[card].aim === "ring")
    if (ring !== 1 && ring !== 2 && ring !== 3) return "Elige un anillo.";
  if (CARDS[card].aim === "ring") return null;
  if (CARDS[card].aim === "spin") {
    const limit = spinLimit(card);
    const steps = Math.abs(target.steps ?? 0);
    if (!Number.isInteger(steps) || steps < 1 || steps > limit) return "Elige cuánto gira.";
    // Rueda trucada solo anuncia el giro: el Ancla puede haber acabado para entonces.
    return card !== "clock" && isAnchored(state, ring as SpinRing)
      ? "Ese anillo está anclado."
      : null;
  }
  if (CARDS[card].aim === "sector" && !sector) return "Elige un sector.";
  switch (card) {
    case "quake":
      return sector.building ? null : "Elige un sector con edificio.";
    case "eruption":
      return sector.owner === state.active && isMineral(sector)
        ? null
        : "Elige un pozo o un filón tuyo.";
    case "defile":
      return sector.owner === state.active &&
        !sector.building &&
        sector.home === null &&
        sector.terrain !== "throne" &&
        sector.terrain !== "ruins"
        ? null
        : "Elige un sector tuyo sin edificio.";
    case "awaken":
      return sector.revealed &&
        sector.guardian === 0 &&
        sector.terrain !== "citadel" &&
        sector.terrain !== "throne" &&
        !sector.building &&
        countUnits(sector.units) === 0
        ? null
        : "Elige un sector descubierto sin tropas, edificio ni guardián.";
    case "truce":
      return sector.home === null ? null : "Las ciudadelas no se pueden invadir.";
  }
  if (card === "rift") {
    if (!sector || sector.owner !== state.active || countUnits(sector.units) === 0)
      return "Elige un ejército tuyo.";
    if (!other || other.id === sector.id || other.ring !== sector.ring)
      return "Elige otro sector del mismo anillo.";
    return entryProblem(state, other, sector.units);
  }
  if (!sector || !other || sector.id === other.id) return "Elige dos sectores.";
  const linked = areAdjacent(state, sector, other);
  if (card === "chain") return linked ? null : "Elige dos sectores vecinos.";
  if (card === "exchange") {
    if (Math.min(sector.ring, other.ring) !== 2 || Math.max(sector.ring, other.ring) !== 3)
      return "Elige un sector del anillo medio y otro del exterior.";
    if (!sector.revealed || !other.revealed)
      return "Los dos sectores tienen que estar descubiertos.";
  } else if (sector.ring !== other.ring) return "Elige dos sectores del mismo anillo.";
  if (card === "bridge") return linked ? "Esos sectores ya son vecinos." : null;
  if (sector.home !== null || other.home !== null) return "Las ciudadelas no se mueven.";
  return null;
}

/** Las acciones que gasta algo sin contar los pecados. Completar una rama deja gratis lo suyo. */
function plainCost(state: PublicState, action: Action): 0 | 1 {
  const { tech } = state.players[state.active];
  switch (action.type) {
    case "march":
      return tech.war > 2 && !state.marched ? 0 : 1;
    case "build":
    case "improve":
      return tech.industry > 2 ? 0 : 1;
    case "card":
      return tech.abyss > 2 ? 0 : 1;
    case "recruit":
    case "research":
    case "swap":
      return 1;
    default:
      return 0;
  }
}

/** El pecado que se gasta para ahorrar la acción, o `null` si no ahorra ninguno. */
export const boonFor = (state: PublicState, action: Action): SinId | null =>
  plainCost(state, action) === 0
    ? null
    : (state.boons.find((sin) => SINS[sin].frees?.includes(action.type)) ?? null);

/** Las acciones que gasta algo: 1, o 0 si no gasta. */
export const actionCost = (state: PublicState, action: Action): 0 | 1 =>
  boonFor(state, action) ? 0 : plainCost(state, action);

function tacticProblem(state: PublicState, tactics: TacticId[]): string | null {
  const { battle } = state;
  if (!battle) return "No hay ninguna batalla.";
  const hand = battle.hands[battle.orders.attack.length === 0 ? "attack" : "defense"];
  if (tactics.length === 0 || tactics.length > roundsToPlan(battle))
    return "Elige una táctica para cada ronda que queda.";
  if (new Set(tactics).size !== tactics.length) return "No puedes repetir una táctica.";
  return tactics.every((id) => hand.includes(id)) ? null : "No tienes esa táctica.";
}

/** Por qué no se puede hacer la acción, o `null` si es legal. */
export function whyNot(state: PublicState, action: Action): string | null {
  if (state.winner !== null) return "La partida ha terminado.";
  const player = state.players[decider(state)];
  if (action.type === "tactic") return tacticProblem(state, action.tactics);
  if (state.battle) return "Antes hay que acabar la batalla.";
  if (action.type === "pick") {
    if (!Object.hasOwn(SINS, action.sin)) return "Ese pecado no existe.";
    if (pickerOf(state) === null) return "Ya tienes pecado en esta ronda.";
    return state.sins[action.sin].by === null ? null : "Ese pecado ya tiene dueño.";
  }
  if (pickerOf(state) !== null) return "Antes hay que elegir pecado.";

  const needsAction = () =>
    state.actionsLeft >= actionCost(state, action) ? null : "No te quedan acciones.";

  switch (action.type) {
    case "borrow": {
      if (!Object.hasOwn(SINS, action.sin)) return "Ese pecado no existe.";
      const { by } = state.sins[action.sin];
      if (by === null) return "Nadie ha elegido ese pecado.";
      if (by === player.id) return "Ese pecado ya es tuyo.";
      if (state.borrowed) return "Ya has usado el pecado de un rival este turno.";
      if (player.souls < RULES.sinPrice) return "Te faltan almas.";
      return SINS[action.sin].cards && player.hand.length >= RULES.handLimit
        ? `En la mano caben ${RULES.handLimit} cartas.`
        : null;
    }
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
      if (recruitCost(sector, action.units) > player.souls) return "Te faltan almas.";
      return needsAction();
    }
    case "build": {
      const sector = state.sectors[action.sector];
      if (!sector || sector.owner !== player.id) return "Ese sector no es tuyo.";
      if (!Object.hasOwn(BUILDINGS, action.building)) return "Ese edificio no existe.";
      if (sector.terrain === "citadel") return "En la ciudadela no se construye.";
      if (sector.building) return "Ya hay un edificio.";
      if (!buildingFits(sector, action.building)) return "Ese edificio no va en este terreno.";
      if (!hasTech(player, BUILDINGS[action.building].tech))
        return "Te falta la tecnología de ese edificio.";
      if (BUILDINGS[action.building].cost > player.brimstone) return "Te falta azufre.";
      return needsAction();
    }
    case "research": {
      if (!TECH_BRANCHES.includes(action.branch)) return "Esa rama no existe.";
      const cost = RULES.techCost[player.tech[action.branch]];
      if (cost === undefined) return "Ya has completado esa rama.";
      if (cost > player.brimstone) return "Te falta azufre.";
      return needsAction();
    }
    case "claim":
      if (!state.missions.includes(action.mission) && !player.missions.includes(action.mission))
        return "No tienes esa misión.";
      if (!missionDone(state, player.id, action.mission)) return "Todavía no la has cumplido.";
      return state.claims < claimLimit(state)
        ? null
        : "Ya no puedes cumplir más misiones este turno.";
    case "swap":
      if (!player.missions.includes(action.mission)) return "No tienes esa misión secreta.";
      return needsAction();
    case "improve": {
      const sector = state.sectors[action.sector];
      if (!sector || sector.owner !== player.id) return "Ese sector no es tuyo.";
      if (!sector.building) return "Ahí no hay edificio.";
      if (sector.level > 1) return "Ese edificio ya es de nivel II.";
      if (BUILDINGS[sector.building].cost > player.brimstone) return "Te falta azufre.";
      return needsAction();
    }
    case "card":
      if (!player.hand.includes(action.card)) return "No tienes esa carta.";
      return needsAction() ?? targetProblem(state, action.card, action.target);
    case "buy": {
      const { souls, brimstone } = cardPrice(player.faction);
      if (player.hand.length >= RULES.handLimit)
        return `En la mano caben ${RULES.handLimit} cartas.`;
      if (player.souls < souls) return "Te faltan almas.";
      return player.brimstone < brimstone ? "Te falta azufre." : null;
    }
    case "twist":
      if (player.faction !== "leviatan") return "Solo Leviatán gira anillos sin carta.";
      if (state.passiveUsed) return "Ya has girado un anillo este turno.";
      if (![1, 2, 3].includes(action.ring) || Math.abs(action.spin) !== 1)
        return "Elige un anillo.";
      return isAnchored(state, action.ring) ? "Ese anillo está anclado." : null;
    case "bid":
      if (!WHEEL_FACES.some((face) => isSameSpin(face, action))) return "Elige un giro.";
      if (!isCount(action.souls) || action.souls < 1) return "Elige cuántas almas pones.";
      return player.souls < action.souls ? "Te faltan almas." : null;
    case "endTurn":
      return null;
  }
}

const SPIN_RINGS = [1, 2, 3] as const;
const SPINS = [1, -1] as const;

/** Todo a lo que se podría apuntar una carta, sin mirar si vale. */
export function cardTargets(state: PublicState, card: CardId): CardTarget[] {
  const { sectors } = state;
  switch (CARDS[card].aim) {
    case "spin":
      return SPIN_RINGS.flatMap((ring) =>
        Array.from({ length: spinLimit(card) }, (_, i) => i + 1).flatMap((steps) =>
          SPINS.map((spin) => ({ ring, steps: steps * spin })),
        ),
      );
    case "sense":
      return SPINS.map((steps) => ({ steps }));
    case "sector":
      return sectors.map((s) => ({ sector: s.id }));
    case "ring":
      return SPIN_RINGS.map((ring) => ({ ring }));
    case "mission":
      return state.missions.map((mission) => ({ mission }));
    case "pair":
      // El orden solo importa en Grieta: de dónde sale el ejército y adónde va.
      return sectors.flatMap((a) =>
        sectors
          .filter((b) => (card === "rift" ? a.owner === state.active : b.id > a.id))
          .map((b) => ({ sector: a.id, sector2: b.id })),
      );
  }
}

/** Todas las acciones legales de quien tiene que decidir. */
export function legalActions(state: PublicState): Action[] {
  const { battle } = state;
  if (pickerOf(state) !== null)
    return SIN_IDS.flatMap((sin): Action[] =>
      state.sins[sin].by === null ? [{ type: "pick", sin }] : [],
    );
  if (battle) {
    const cards = battle.hands[battle.orders.attack.length === 0 ? "attack" : "defense"];
    return cards.flatMap((id): Action[] => (id ? [{ type: "tactic", tactics: [id] }] : []));
  }
  const player = state.players[decider(state)];
  const hand = [...new Set(player.hand)].filter((card): card is CardId => card !== null);
  const options: Action[] = [];

  options.push({ type: "endTurn" }, { type: "buy" });
  for (const sin of SIN_IDS) options.push({ type: "borrow", sin });
  for (const card of hand)
    for (const target of cardTargets(state, card)) options.push({ type: "card", card, target });
  for (const ring of SPIN_RINGS)
    for (const spin of SPINS) options.push({ type: "twist", ring, spin });
  for (const face of WHEEL_FACES)
    for (let souls = 1; souls <= player.souls; souls++)
      options.push({ type: "bid", ...face, souls });

  for (const mission of [...state.missions, ...player.missions])
    if (mission) options.push({ type: "claim", mission });

  const free = state.boons.length > 0 || TECH_BRANCHES.some((branch) => player.tech[branch] > 2);
  if (state.actionsLeft > 0 || free) {
    for (const mission of player.missions) if (mission) options.push({ type: "swap", mission });
    for (const branch of TECH_BRANCHES) options.push({ type: "research", branch });
    for (const sector of state.sectors) {
      if (sector.owner !== player.id) continue;
      options.push({ type: "improve", sector: sector.id });
      for (const building of BUILDING_IDS)
        options.push({ type: "build", sector: sector.id, building });
      if (canRecruitAt(sector, player.id) && (state.actionsLeft > 0 || free)) {
        const room = RULES.stackLimit - countUnits(sector.units);
        const most = noUnits();
        for (const type of UNIT_TYPES) {
          const price = recruitCost(sector, { ...noUnits(), [type]: 1 });
          const affordable = Math.floor(player.souls / price);
          most[type] = Math.min(room, affordable);
        }
        for (const units of subsetsOf(most, room))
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
