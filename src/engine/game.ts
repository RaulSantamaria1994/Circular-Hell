import {
  addUnits,
  countUnits,
  isAnchored,
  neighbors,
  noUnits,
  RING_SIZES,
  spinsOf,
  subtractUnits,
  weakest,
} from "./board.ts";
import { baseStrength, isDefended, levelsOf, type Side, yieldOf } from "./combat.ts";
import {
  BUILDINGS,
  CARD_IDS,
  CARDS,
  CHAMPIONS,
  cardPrice,
  EFFECTS,
  FACTION_IDS,
  FACTIONS,
  MISSION_IDS,
  MISSIONS,
  REAVER_KILLS,
  RULES,
  TILES,
  UNITS,
} from "./data.ts";
import { actionCost, recruitCost, whyNot } from "./legal.ts";
import { secretLimit } from "./missions.ts";
import { rollDie, shuffle } from "./rng.ts";
import type {
  Action,
  BattleSide,
  BuildingId,
  CardId,
  CardTarget,
  Effect,
  FactionId,
  Feats,
  GameState,
  MissionId,
  NewEvent,
  Player,
  PlayerId,
  PublicState,
  Result,
  Ring,
  Sector,
  Seed,
  SpinRing,
  Units,
  WheelFace,
} from "./types.ts";

export const STATE_VERSION = 5;
const EVENT_MEMORY = 80;

const noFeats = (): Feats => ({
  wins: 0,
  centerWins: 0,
  upsets: 0,
  kills: 0,
  raids: 0,
  captures: 0,
  guardians: 0,
  cards: 0,
  spins: 0,
});

export interface GameConfig {
  seed: Seed;
  /** Facción de cada asiento, en orden de turno. */
  factions?: FactionId[];
}

export function createGame({ seed, factions = FACTION_IDS }: GameConfig): GameState {
  if (new Set(factions).size !== 4) throw new Error("Hacen falta cuatro demonios distintos.");
  const rng = { rng: typeof seed === "number" ? seed >>> 0 : seed };
  const state: GameState = {
    version: STATE_VERSION,
    rng: 0,
    round: 1,
    active: 0,
    actionsLeft: 0,
    passiveUsed: false,
    marched: false,
    feats: noFeats(),
    claims: 0,
    missions: [],
    publicClaimed: false,
    players: factions.map((faction, seat) => ({
      id: seat as PlayerId,
      faction,
      souls: RULES.startingSouls + RULES.seatSouls[seat],
      brimstone: RULES.startingBrimstone,
      dominion: 0,
      hand: [],
      elite: [],
      tech: { war: 0, industry: 0, abyss: 0 },
      stands: 0,
      missions: [],
    })),
    sectors: createSectors(rng),
    rotation: [0, 0, 0, 0],
    wheel: { ring: 1, spin: 1 },
    wheelBag: [],
    deck: shuffle(
      rng,
      CARD_IDS.flatMap((id) => Array<CardId>(CARDS[id].copies).fill(id)),
    ),
    discard: [],
    missionDeck: shuffle(rng, MISSION_IDS),
    missionDiscard: [],
    effects: [],
    events: [],
    nextEvent: 1,
    winner: null,
  };
  state.rng = rng.rng;
  state.wheel = drawWheel(state);
  for (const player of state.players) draw(state, player, RULES.startingHand);
  for (const player of state.players) drawSecrets(state, player);
  drawMissions(state, state.missions, RULES.publicMissions);
  startTurn(state);
  return state;
}

function createSectors(rng: { rng: Seed }): Sector[] {
  const sectors: Sector[] = [];
  const add = (ring: Ring, index: number, data: Partial<Sector>) =>
    sectors.push({
      id: sectors.length,
      ring,
      index,
      terrain: null,
      yield: 0,
      guardian: 0,
      revealed: false,
      home: null,
      owner: null,
      units: noUnits(),
      building: null,
      level: 0,
      ...data,
    });

  add(0, 0, { terrain: "throne", guardian: RULES.throneGuardian, revealed: true });
  for (const ring of [1, 2] as const) {
    const tiles = shuffle(rng, TILES[ring]);
    for (let i = 0; i < RING_SIZES[ring]; i++) add(ring, i, { ...tiles[i] });
  }
  const outer = shuffle(rng, TILES[3]);
  for (let i = 0; i < RING_SIZES[3]; i++) {
    const seat = (i / 2) as PlayerId;
    if (i % 2 === 0)
      add(3, i, {
        terrain: "citadel",
        revealed: true,
        home: seat,
        owner: seat,
        units: { ...noUnits(), imp: 2, hound: 1 },
      });
    else add(3, i, { ...outer[(i - 1) / 2] });
  }
  return sectors;
}

/** Aplica una acción. Devuelve un estado nuevo o el motivo del rechazo; nunca cambia el recibido. */
export function applyAction(state: GameState, action: Action): Result {
  const reason = whyNot(state, action);
  if (reason) return { ok: false, reason };
  const next = structuredClone(state);
  perform(next, action);
  return { ok: true, state: next };
}

/** Lo que cambia cuando pasa el turno, se tiran dados, se roba o se descubre algo. */
const unknowns = ({ active, round, winner, rng, sectors, ...rest }: GameState) =>
  JSON.stringify([
    [active, round, winner, rng],
    [rest.deck.length, rest.missionDeck.length, rest.wheelBag.length],
    sectors.map((sector) => sector.revealed),
  ]);

/**
 * Los estados a los que puede volver quien acaba de pasar de `before` a `after`, del más antiguo al
 * más reciente. Si ha salido algo que no se sabía, ninguno: deshacer no sirve para probar suerte.
 */
export function remember(past: GameState[], before: GameState, after: GameState): GameState[] {
  if (unknowns(before) !== unknowns(after)) return [];
  return [...past, { ...before, events: [] }];
}

/** Vuelve a un estado recordado. La crónica no se borra: cuenta que se ha deshecho una acción. */
export function undo(state: GameState, to: GameState): GameState {
  const next = structuredClone({ ...to, events: state.events, nextEvent: state.nextEvent });
  emit(next, { type: "undo", player: next.active });
  return next;
}

function perform(state: GameState, action: Action): void {
  const player = state.players[state.active];
  state.actionsLeft -= actionCost(state, action);
  switch (action.type) {
    case "march":
      state.marched = true;
      enter(state, action.from, action.to, action.units);
      return;
    case "recruit": {
      const sector = state.sectors[action.sector];
      player.souls -= recruitCost(sector, action.units);
      sector.units = addUnits(sector.units, action.units);
      emit(state, {
        type: "recruit",
        player: player.id,
        sector: sector.id,
        units: action.units,
      });
      return;
    }
    case "build":
      raise(state, player, state.sectors[action.sector], action.building);
      return;
    case "improve": {
      const sector = state.sectors[action.sector];
      if (sector.building) raise(state, player, sector, sector.building);
      return;
    }
    case "train":
      player.brimstone -= UNITS[action.unit].training ?? 0;
      player.elite.push(action.unit);
      emit(state, { type: "train", player: player.id, unit: action.unit });
      return;
    case "research": {
      player.brimstone -= RULES.techCost[player.tech[action.branch]];
      const level = ++player.tech[action.branch];
      emit(state, { type: "research", player: player.id, branch: action.branch, level });
      return;
    }
    case "claim":
      claim(state, player, action.mission);
      return;
    case "swap":
      // Roba antes de descartar, para que no pueda volver la misma.
      drawMissions(state, player.missions, player.missions.length + 1);
      dropSecret(state, player, action.mission);
      emit(state, { type: "swap", player: player.id });
      return;
    case "card":
      playCard(state, player, action.card, action.target);
      return;
    case "buy":
      player.brimstone -= cardPrice(player.faction);
      draw(state, player, 1);
      emit(state, { type: "buy", player: player.id });
      return;
    case "twist":
      player.souls += FACTIONS.leviatan.twistSouls;
      state.passiveUsed = true;
      rotate(state, action.ring, action.spin, player.id, "passive");
      return;
    case "endTurn":
      endTurn(state);
  }
}

/** Levanta un edificio o le sube un nivel: cuesta lo mismo y hace efecto al momento. */
function raise(state: GameState, player: Player, sector: Sector, building: BuildingId): void {
  player.brimstone -= BUILDINGS[building].cost;
  sector.building = building;
  sector.level++;
  emit(state, {
    type: "build",
    player: player.id,
    sector: sector.id,
    building,
    level: sector.level,
  });
  if (building === "mine")
    player[sector.terrain === "souls" ? "souls" : "brimstone"] += RULES.mineYield;
  if (building === "pandemonium" && sector.level === 1)
    state.actionsLeft += RULES.pandemoniumActions;
  // Solo la misión de este nivel: las cumplidas se reponen en la cosecha.
  if (building === "altar") {
    const { missions } = player;
    const count = Math.min(secretLimit(state, player.id), missions.length + RULES.altarMissions);
    drawMissions(state, missions, count);
  }
}

function emit(state: GameState, event: NewEvent): void {
  state.events.push({ ...event, id: state.nextEvent++ });
  if (state.events.length > EVENT_MEMORY) state.events.shift();
}

function draw(state: GameState, player: Player, count: number): number {
  let drawn = 0;
  while (drawn < count && player.hand.length < RULES.handLimit) {
    if (state.deck.length === 0) {
      state.deck = shuffle(state, state.discard);
      state.discard = [];
    }
    const card = state.deck.pop();
    if (!card) break;
    player.hand.push(card);
    drawn++;
  }
  return drawn;
}

// --- Misiones ---

/** Añade misiones hasta tener `count`. Si se acaban, se barajan las ya usadas. */
function drawMissions(state: GameState, to: (MissionId | null)[], count: number): void {
  while (to.length < count) {
    if (state.missionDeck.length === 0) {
      state.missionDeck = shuffle(state, state.missionDiscard);
      state.missionDiscard = [];
    }
    const mission = state.missionDeck.pop();
    if (!mission) return;
    to.push(mission);
  }
}

const drawSecrets = (state: GameState, player: Player) =>
  drawMissions(state, player.missions, secretLimit(state, player.id));

function dropSecret(state: GameState, player: Player, mission: MissionId): void {
  player.missions.splice(player.missions.indexOf(mission), 1);
  state.missionDiscard.push(mission);
}

function claim(state: GameState, player: Player, mission: MissionId): void {
  const { dominion, target, pays } = MISSIONS[mission];
  const secret = player.missions.includes(mission);
  if (pays) player[pays] -= target;
  player.dominion += dominion;
  state.claims++;
  if (secret) dropSecret(state, player, mission);
  else {
    state.publicClaimed = true;
    replacePublic(state, mission);
  }
  emit(state, { type: "claim", player: player.id, mission, secret, dominion });
}

/** Retira una misión pública y descubre otra. */
function replacePublic(state: GameState, mission: MissionId): void {
  state.missions.splice(state.missions.indexOf(mission), 1);
  drawMissions(state, state.missions, RULES.publicMissions);
  state.missionDiscard.push(mission);
}

// --- Rondas y turnos ---

function drawWheel(state: GameState): WheelFace {
  if (state.wheelBag.length === 0) {
    const faces = ([1, 2, 3] as const).flatMap((ring): WheelFace[] => [
      { ring, spin: 1 },
      { ring, spin: -1 },
    ]);
    state.wheelBag = shuffle(state, faces);
  }
  return state.wheelBag.pop() as WheelFace;
}

/** Lo que da la cosecha de un jugador con el tablero como está. */
export function harvestOf(state: Pick<GameState, "sectors" | "players" | "effects">, id: PlayerId) {
  const player = state.players[id];
  const gain = { souls: 0, brimstone: 0, cards: 0, dominion: 0 };
  for (const sector of state.sectors) {
    if (sector.owner !== id) continue;
    if (sector.terrain === "citadel") {
      gain.souls += RULES.citadelSouls;
      gain.brimstone += RULES.citadelBrimstone;
    }
    if (sector.terrain === "throne") gain.dominion += RULES.throneDominion;
    if (sector.terrain === "ruins") gain.cards += sector.yield;
    const mined = yieldOf(sector);
    const dark = state.effects.some(
      (effect) => effect.card === "eclipse" && effect.ring === sector.ring,
    );
    if (sector.terrain === "bones" || (sector.terrain === "souls" && !dark)) gain.souls += mined;
    if (sector.terrain === "brimstone" || sector.terrain === "crater") gain.brimstone += mined;
    if (player.faction === "mammon") gain.souls += sector.units.champion * CHAMPIONS.mammonSouls;
  }
  if (player.faction === "mammon") gain.brimstone += FACTIONS.mammon.brimstone;
  return gain;
}

/** Lo que dará la próxima cosecha de un jugador: algunos efectos habrán acabado para entonces. */
export function nextHarvest(state: PublicState, id: PlayerId) {
  const wait = (player: PlayerId) => (player - state.active + 3) % 4;
  const effects = state.effects.filter((effect) => wait(effect.player) > wait(id));
  return harvestOf({ ...state, effects }, id);
}

function startTurn(state: GameState): void {
  const player = state.players[state.active];
  state.effects = state.effects.filter((effect) => effect.player !== player.id);
  const gain = harvestOf(state, player.id);
  state.actionsLeft = RULES.actionsPerTurn;
  if (levelsOf(state, player.id, "pandemonium") > 0) state.actionsLeft += RULES.pandemoniumActions;
  state.passiveUsed = false;
  state.marched = false;
  state.feats = noFeats();
  state.claims = 0;
  player.souls += gain.souls;
  player.brimstone += gain.brimstone;
  player.dominion += gain.dominion;
  emit(state, { type: "turn", player: player.id, round: state.round });
  emit(state, {
    type: "harvest",
    player: player.id,
    ...gain,
    cards: draw(state, player, gain.cards),
  });
  drawSecrets(state, player);
  if (player.faction === "belcebu") breed(state, player);
}

/** La unidad propia de Belcebú cría Diablillos en su sector, si caben. */
function breed(state: GameState, player: Player): void {
  const nest = state.sectors.find((s) => s.owner === player.id && s.units.champion > 0);
  if (!nest || countUnits(nest.units) + CHAMPIONS.belcebuImps > RULES.stackLimit) return;
  const units = { ...noUnits(), imp: CHAMPIONS.belcebuImps };
  nest.units = addUnits(nest.units, units);
  emit(state, { type: "recruit", player: player.id, sector: nest.id, units });
}

function endTurn(state: GameState): void {
  state.players[state.active].stands = 0;
  if (state.active < 3) {
    state.active = (state.active + 1) as PlayerId;
    startTurn(state);
    return;
  }
  const { ring, spin } = state.wheel;
  if (isAnchored(state, ring)) emit(state, { type: "held", ring });
  else rotate(state, ring, spin, null, "wheel");
  state.wheel = drawWheel(state);
  if (!state.publicClaimed) {
    const [mission] = state.missions;
    replacePublic(state, mission);
    emit(state, { type: "expire", mission });
  }
  state.publicClaimed = false;
  const reached = state.players.some((p) => p.dominion >= RULES.dominionGoal);
  if (reached || state.round >= RULES.maxRounds) {
    state.winner = ranking(state)[0];
    emit(state, { type: "over", winner: state.winner });
    return;
  }
  state.round++;
  state.active = 0;
  startTurn(state);
}

/** Clasificación: Dominio, sectores, recursos y, si persiste el empate, quien juega más tarde. */
export function ranking(state: Pick<GameState, "players" | "sectors">): PlayerId[] {
  const land = (id: PlayerId) => state.sectors.filter((s) => s.owner === id).length;
  return [...state.players]
    .sort(
      (a, b) =>
        b.dominion - a.dominion ||
        land(b.id) - land(a.id) ||
        b.souls + b.brimstone - a.souls - a.brimstone ||
        b.id - a.id,
    )
    .map((p) => p.id);
}

function rotate(
  state: GameState,
  ring: SpinRing,
  steps: number,
  player: PlayerId | null,
  cause: "wheel" | "card" | "passive",
): void {
  state.rotation[ring] += steps;
  if (player !== null) state.feats.spins += Math.abs(steps);
  emit(state, { type: "rotate", ring, steps, player, cause });
}

// --- Cartas ---

function playCard(state: GameState, player: Player, card: CardId, target: CardTarget): void {
  state.feats.cards++;
  emit(state, { type: "card", player: player.id, card });
  player.hand.splice(player.hand.indexOf(card), 1);
  state.discard.push(card);

  const sector = state.sectors[target.sector ?? 0];
  const other = state.sectors[target.sector2 ?? 0];
  const ring = target.ring as SpinRing;
  const last = (effect: Effect) => {
    state.effects.push(effect);
    emit(state, { type: "effect", player: player.id, effect });
  };
  switch (card) {
    case "clock":
      state.wheel = {
        ring,
        spin: (target.steps as number) > 0 ? 1 : -1,
      };
      emit(state, { type: "wheel", player: player.id, ...state.wheel });
      draw(state, player, EFFECTS.clockCards);
      return;
    case "eruption":
      sector.yield += EFFECTS.eruption;
      emit(state, { type: "eruption", player: player.id, sector: sector.id });
      return;
    case "defile":
      sector.terrain = "ruins";
      sector.yield = 1;
      emit(state, { type: "defile", player: player.id, sector: sector.id });
      return;
    case "awaken": {
      const previous = sector.owner;
      sector.owner = null;
      sector.guardian = RULES.awakenedGuardian;
      emit(state, { type: "awaken", player: player.id, sector: sector.id, previous });
      return;
    }
    case "gear":
    case "vortex":
    case "surge":
    case "maelstrom":
      for (const [each, steps] of spinsOf(state, card, ring, target.steps as number))
        rotate(state, each, steps, player.id, "card");
      if (card === "surge") state.actionsLeft += EFFECTS.surgeActions;
      return;
    case "quake": {
      const { building } = sector;
      if (!building) return;
      sector.level--;
      if (sector.level === 0) sector.building = null;
      emit(state, {
        type: "quake",
        player: player.id,
        sector: sector.id,
        building,
        level: sector.level,
      });
      return;
    }
    case "fault":
    case "exchange":
      [sector.ring, other.ring] = [other.ring, sector.ring];
      [sector.index, other.index] = [other.index, sector.index];
      emit(state, { type: card, player: player.id, sectors: [sector.id, other.id] });
      return;
    case "rift":
      enter(state, sector.id, other.id, { ...sector.units });
      return;
    case "edict":
      if (!target.mission) return;
      replacePublic(state, target.mission);
      emit(state, { type: "edict", player: player.id, mission: target.mission });
      return;
    case "chain":
    case "bridge":
      last({ player: player.id, card, sectors: [sector.id, other.id] });
      return;
    case "anchor":
    case "eclipse":
      last({ player: player.id, card, ring });
      return;
    case "truce":
      last({ player: player.id, card, sector: sector.id });
  }
}

// --- Marcha y batalla ---

function enter(state: GameState, fromId: number, toId: number, units: Units): void {
  const from = state.sectors[fromId];
  const to = state.sectors[toId];
  const attacker = state.active;
  emit(state, { type: "march", player: attacker, from: fromId, to: toId, units });
  if (!to.revealed) {
    to.revealed = true;
    emit(state, { type: "reveal", player: attacker, sector: toId });
  }
  if (!isDefended(to, attacker)) {
    from.units = subtractUnits(from.units, units);
    occupy(state, to, attacker, units);
    return;
  }
  fight(state, from, to, units);
}

function occupy(state: GameState, sector: Sector, player: PlayerId, units: Units): void {
  const previous = sector.owner;
  sector.units = previous === player ? addUnits(sector.units, units) : { ...units };
  sector.guardian = 0;
  if (previous === player) return;
  state.feats.captures++;
  if (previous !== null && sector.building) state.feats.raids++;
  sector.owner = player;
  emit(state, { type: "capture", player, sector: sector.id, previous });
}

function fight(state: GameState, from: Sector, to: Sector, units: Units): void {
  const attacker = state.active;
  const defender = to.owner;
  const side = (stance: Side, player: PlayerId | null, army: Units): BattleSide => {
    const base = baseStrength(state, stance, player, army, to);
    const die = rollDie(state);
    return { player, units: { ...army }, base, die, total: base + die, losses: noUnits() };
  };
  const attack = side("attack", attacker, units);
  const defense = side("defense", defender, to.units);

  const attackerWins = attack.total > defense.total;
  const [winner, loser] = attackerWins ? [attack, defense] : [defense, attack];
  const pyrrhic = Math.abs(attack.total - defense.total) <= RULES.pyrrhicMargin;
  if (pyrrhic && countUnits(winner.units) > 1) winner.losses = weakest(winner.units, 1);
  loser.losses = weakest(
    loser.units,
    Math.ceil(countUnits(loser.units) / 2) + (winner.units.reaver > 0 ? REAVER_KILLS : 0),
  );

  let retreat: number | null = null;
  if (attackerWins) {
    from.units = subtractUnits(from.units, units);
    const survivors = subtractUnits(defense.units, defense.losses);
    if (countUnits(survivors) > 0 && defender !== null) {
      const refuge = findRefuge(state, to, defender);
      const room = refuge ? RULES.stackLimit - countUnits(refuge.units) : 0;
      const crushed = weakest(survivors, Math.max(0, countUnits(survivors) - room));
      defense.losses = addUnits(defense.losses, crushed);
      if (refuge && room > 0) {
        refuge.units = addUnits(refuge.units, subtractUnits(survivors, crushed));
        retreat = refuge.id;
      }
    }
    to.units = noUnits();
  } else {
    from.units = subtractUnits(from.units, attack.losses);
    to.units = subtractUnits(to.units, defense.losses);
  }

  if (attackerWins) {
    const { feats } = state;
    if (defender === null) {
      if (to.guardian >= RULES.strongGuardian) feats.guardians++;
    } else {
      feats.wins++;
      if (to.ring < 2) feats.centerWins++;
      if (state.players[defender].dominion > state.players[attacker].dominion) feats.upsets++;
    }
  }
  if (!attackerWins && defender !== null) state.players[defender].stands++;
  if (defender !== null) state.feats.kills += countUnits(defense.losses);

  const spoils =
    attackerWins && state.players[attacker].faction === "baal" ? FACTIONS.baal.plunder : 0;
  let cards = 0;
  if (winner.player !== null) {
    const victor = state.players[winner.player];
    victor.souls += spoils;
    if (defender !== null)
      cards = draw(state, victor, levelsOf(state, victor.id, "arena") * RULES.arenaCards);
  }
  emit(state, {
    type: "battle",
    sector: to.id,
    attack,
    defense,
    attackerWins,
    retreat,
    spoils,
    cards,
  });

  for (const { player, losses } of [attack, defense])
    if (player !== null) mourn(state, player, losses);
  if (attackerWins) occupy(state, to, attacker, subtractUnits(units, attack.losses));
}

/** Belcebú cobra por cada tropa suya que muere. */
function mourn(state: GameState, player: PlayerId, losses: Units): void {
  if (state.players[player].faction === "belcebu")
    state.players[player].souls += countUnits(losses) * FACTIONS.belcebu.soulsPerOwnDeath;
}

/** Sector propio vecino con más hueco. */
function findRefuge(state: GameState, sector: Sector, owner: PlayerId): Sector | undefined {
  return neighbors(state, sector)
    .filter((s) => s.owner === owner)
    .sort((a, b) => countUnits(a.units) - countUnits(b.units) || a.id - b.id)[0];
}
