import { isRouted, lossesOf, playRound } from "./battle.ts";
import {
  addUnits,
  countUnits,
  isAnchored,
  isEclipsed,
  isSameSpin,
  leadingSpin,
  noUnits,
  RING_SIZES,
  spinsOf,
  subtractUnits,
  WHEEL_FACES,
} from "./board.ts";
import { forceOf, guardsOf, isDefended, levelsOf, yieldOf } from "./combat.ts";
import {
  BUILDINGS,
  CARD_IDS,
  CARDS,
  cardPrice,
  EFFECTS,
  FACTION_IDS,
  FACTIONS,
  MISSION_IDS,
  MISSIONS,
  POWER_IDS,
  POWERS,
  RULES,
  SIN_IDS,
  SINS,
  TILES,
} from "./data.ts";
import { actionCost, boonFor, decider, pickerOf, recruitCost, sinOf, whyNot } from "./legal.ts";
import { secretLimit } from "./missions.ts";
import { bonusOf, powerPrice } from "./powers.ts";
import { shuffle } from "./rng.ts";
import { newStory, record } from "./story.ts";
import { drawTactics } from "./tactics.ts";
import type {
  Action,
  Battle,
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
  Side,
  Sin,
  SinId,
  SpinRing,
  TacticId,
  Units,
  WheelFace,
} from "./types.ts";

export const STATE_VERSION = 9;
const EVENT_MEMORY = 80;
const SIDES: Side[] = ["attack", "defense"];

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

const noSins = () =>
  Object.fromEntries(SIN_IDS.map((sin) => [sin, { by: null, souls: 0 }])) as Record<SinId, Sin>;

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
    done: [],
    sins: noSins(),
    boons: [],
    borrowed: false,
    feats: noFeats(),
    battle: null,
    claims: 0,
    missions: [],
    table: [],
    publicClaimed: false,
    players: factions.map((faction, seat) => ({
      id: seat as PlayerId,
      faction,
      souls: RULES.startingSouls + RULES.seatSouls[seat],
      brimstone: RULES.startingBrimstone,
      dominion: 0,
      hand: [],
      powers: [],
      stands: 0,
      missions: [],
    })),
    sectors: createSectors(rng),
    rotation: [0, 0, 0, 0],
    wheel: { ring: 1, spin: 1 },
    bids: [],
    wheelBag: [],
    deck: shuffle(
      rng,
      CARD_IDS.flatMap((id) => Array<CardId>(CARDS[id].copies).fill(id)),
    ),
    discard: [],
    missionDeck: shuffle(rng, MISSION_IDS),
    missionDiscard: [],
    powerDeck: shuffle(rng, POWER_IDS),
    effects: [],
    events: [],
    story: newStory(),
    nextEvent: 1,
    winner: null,
  };
  state.rng = rng.rng;
  state.wheel = drawWheel(state);
  for (const player of state.players) draw(state, player, RULES.startingHand);
  for (const player of state.players) drawSecrets(state, player);
  drawMissions(state, state.missions, RULES.publicMissions);
  fillTable(state);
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
 * Un pecado elegido tampoco se cambia, porque los demás eligen después.
 */
export function remember(past: GameState[], before: GameState, after: GameState): GameState[] {
  if (pickerOf(before) !== null || before.battle || after.battle) return [];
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
  const player = state.players[decider(state)];
  const boon = boonFor(state, action);
  state.actionsLeft -= actionCost(state, action);
  if (boon) state.boons.splice(state.boons.indexOf(boon), 1);
  if (action.type === "march" || action.type === "recruit") state.done.push(action.type);
  switch (action.type) {
    case "pick": {
      const sin = state.sins[action.sin];
      const { souls } = sin;
      player.souls += souls;
      Object.assign(sin, { by: player.id, souls: 0 });
      emit(state, { type: "pick", player: player.id, sin: action.sin, souls });
      if (pickerOf(state) !== null) return;
      for (const id of SIN_IDS)
        if (state.sins[id].by === null) state.sins[id].souls += RULES.sinSouls;
      startTurn(state);
      return;
    }
    case "borrow": {
      const owner = state.sins[action.sin].by as PlayerId;
      player.souls -= RULES.sinPrice;
      state.players[owner].souls += RULES.sinPrice;
      state.borrowed = true;
      indulge(state, player, action.sin, owner);
      return;
    }
    case "march":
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
    case "power": {
      const { power } = action;
      player.brimstone -= powerPrice(player);
      player.powers.push(power);
      state.table.splice(state.table.indexOf(power), 1);
      emit(state, { type: "power", player: player.id, power });
      grow(state, player, POWERS[power].missions ?? 0);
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
    case "buy": {
      const { souls, brimstone } = cardPrice(player.faction);
      player.souls -= souls;
      player.brimstone -= brimstone;
      draw(state, player, 1);
      emit(state, { type: "buy", player: player.id });
      return;
    }
    case "twist":
      player.souls += FACTIONS.leviatan.twistSouls;
      state.passiveUsed = true;
      rotate(state, action.ring, action.spin, player.id, "passive");
      return;
    case "bid": {
      const { ring, spin, souls } = action;
      const bid = { player: player.id, ring, spin, souls };
      player.souls -= souls;
      state.bids.push({ ...bid });
      // Las almas puestas seguidas en el mismo giro ocupan una sola línea de la crónica.
      const last = state.events.at(-1);
      if (last?.type === "bid" && last.player === player.id && isSameSpin(last, bid)) {
        state.events.pop();
        bid.souls += last.souls;
      }
      emit(state, { type: "bid", ...bid });
      return;
    }
    case "tactic":
      if (state.battle) pickTactics(state, state.battle, action.tactics);
      return;
    case "endTurn":
      endTurn(state);
  }
}

/** Un pecado hace efecto. Lo que ahorra una acción o deja cumplir más misiones espera a usarse. */
function indulge(state: GameState, player: Player, sin: SinId, from: PlayerId | null): void {
  const { brimstone = 0, cards = 0 } = SINS[sin];
  player.brimstone += brimstone;
  draw(state, player, cards);
  state.boons.push(sin);
  emit(state, { type: "sin", player: player.id, sin, from });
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
  if (building === "mine" && !isEclipsed(state, sector))
    player[sector.terrain === "souls" ? "souls" : "brimstone"] += RULES.mineYield;
  if (building === "pandemonium" && sector.level === 1)
    state.actionsLeft += RULES.pandemoniumActions;
  if (building === "altar") grow(state, player, RULES.altarMissions);
}

/** Roba las misiones secretas que añade lo que se acaba de comprar. Las cumplidas se reponen en la cosecha. */
function grow(state: GameState, { id, missions }: Player, extra: number): void {
  drawMissions(state, missions, Math.min(secretLimit(state, id), missions.length + extra));
}

/** Saca poderes a la mesa hasta llenarla, mientras queden. */
function fillTable({ table, powerDeck }: GameState): void {
  table.push(...powerDeck.splice(0, RULES.tablePowers - table.length));
}

function emit(state: GameState, event: NewEvent): void {
  const numbered = { ...event, id: state.nextEvent++ };
  state.events.push(numbered);
  if (state.story) record(state.story, state.round, numbered);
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
    state.wheelBag = shuffle(state, WHEEL_FACES);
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
    if (sector.terrain === "bones" || sector.terrain === "souls")
      gain.souls += isEclipsed(state, sector) ? 0 : mined;
    if (sector.terrain === "brimstone" || sector.terrain === "crater") gain.brimstone += mined;
  }
  if (player.faction === "mammon") gain.brimstone += FACTIONS.mammon.brimstone;
  for (const what of ["souls", "brimstone", "cards"] as const) gain[what] += bonusOf(player, what);
  return gain;
}

/** Lo que dará la próxima cosecha de un jugador: algunos efectos habrán acabado para entonces. */
export function nextHarvest(state: PublicState, id: PlayerId) {
  // Mientras se elige pecado nadie ha empezado su turno: el último en jugar fue el cuarto.
  const last = pickerOf(state) === null ? state.active : 3;
  const wait = (player: PlayerId) => (player - last + 3) % 4;
  const effects = state.effects.filter((effect) => wait(effect.player) > wait(id));
  return harvestOf({ ...state, effects }, id);
}

/** Las acciones con las que un demonio empieza su turno. */
export const turnActions = (state: Pick<GameState, "sectors">, id: PlayerId): number =>
  RULES.actionsPerTurn + (levelsOf(state, id, "pandemonium") > 0 ? RULES.pandemoniumActions : 0);

/** Olvida el turno anterior y acaba lo que duraba hasta el de quien juega ahora. */
function clearTurn(state: GameState): void {
  state.effects = state.effects.filter((effect) => effect.player !== state.active);
  state.actionsLeft = 0;
  state.passiveUsed = false;
  state.done = [];
  state.boons = [];
  state.borrowed = false;
  state.feats = noFeats();
  state.claims = 0;
}

function startTurn(state: GameState): void {
  clearTurn(state);
  const player = state.players[state.active];
  const gain = harvestOf(state, player.id);
  state.actionsLeft = turnActions(state, player.id);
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
  const sin = sinOf(state, player.id);
  if (sin) indulge(state, player, sin, null);
}

function endTurn(state: GameState): void {
  state.players[state.active].stands = 0;
  // Al acabar el turno y no al comprar: así la compra se puede deshacer.
  fillTable(state);
  if (state.active < 3) {
    state.active = (state.active + 1) as PlayerId;
    startTurn(state);
    return;
  }
  const { ring, spin } = leadingSpin(state);
  if (isAnchored(state, ring)) emit(state, { type: "held", ring });
  else rotate(state, ring, spin, null, "wheel");
  state.wheel = drawWheel(state);
  state.bids = [];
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
  // Entre ronda y ronda se elige pecado, y lo del cuarto no es de nadie más.
  clearTurn(state);
  for (const sin of SIN_IDS) state.sins[sin].by = null;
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
      state.wheel = { ring, spin: (target.steps as number) > 0 ? 1 : -1 };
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

/** Anota la elección de quien decide. */
function pickTactics(state: GameState, battle: Battle, tactics: TacticId[]): void {
  const side = battle.orders.attack.length === 0 ? "attack" : "defense";
  battle.orders[side] = [...tactics];
  battle.hands[side] = battle.hands[side].filter((id) => id === null || !tactics.includes(id));
  proceed(state);
}

/** Empieza una batalla: reparte tácticas y espera a que elijan. */
function fight(state: GameState, from: Sector, to: Sector, units: Units): void {
  from.units = subtractUnits(from.units, units);
  const guards = guardsOf(to);
  // Un guardián no elige: juega la primera carta del mazo de los Colosos.
  const [blind] = guards > 0 ? drawTactics(state, { ...noUnits(), colossus: guards }) : [];
  state.battle = {
    from: from.id,
    to: to.id,
    units: { ...units },
    guards,
    hands: {
      attack: drawTactics(state, units),
      defense: guards > 0 ? [blind] : drawTactics(state, to.units),
    },
    orders: { attack: [], defense: [] },
    rounds: [],
  };
  proceed(state);
}

/** Juega las rondas para las que los dos bandos tienen táctica, y cierra la batalla si acaba. */
function proceed(state: GameState): void {
  while (state.battle) {
    const { battle } = state;
    const { hands, orders, rounds, guards } = battle;
    // Con una sola táctica no hay nada que elegir.
    for (const side of SIDES)
      if (orders[side].length === 0 && hands[side].length === 1)
        orders[side] = hands[side].splice(0);
    const [attack, defense] = SIDES.map((side) => orders[side][0]);
    if (!attack || !defense) return;
    for (const side of SIDES) orders[side].shift();

    const to = state.sectors[battle.to];
    const force = (side: Side, player: PlayerId | null, units: Units) =>
      forceOf(state, side, player, units, to, rounds.length);
    const round = playRound(
      state,
      {
        attack: force("attack", state.active, battle.units),
        defense: force("defense", to.owner, to.units),
      },
      { attack, defense },
    );
    rounds.push(round);
    battle.units = subtractUnits(battle.units, round.attack.losses);
    if (guards === 0) to.units = subtractUnits(to.units, round.defense.losses);
    const standing = guards === 0 && countUnits(to.units) > 0 && countUnits(battle.units) > 0;
    if (!standing || rounds.length === RULES.battleRounds) settle(state, battle);
  }
}

/** Si quien ataca se queda el sector. */
function isConquered({ units, guards, rounds }: Battle, to: Sector): boolean {
  if (countUnits(units) === 0) return false;
  return guards > 0 ? isRouted(rounds[0], guards) : countUnits(to.units) === 0;
}

function settle(state: GameState, battle: Battle): void {
  state.battle = null;
  const { rounds, guards, units } = battle;
  const from = state.sectors[battle.from];
  const to = state.sectors[battle.to];
  const attacker = state.active;
  const defender = to.owner;
  const attackerWins = isConquered(battle, to);
  const fallen = { attack: lossesOf(rounds, "attack"), defense: lossesOf(rounds, "defense") };
  const attack = { player: attacker, units: addUnits(units, fallen.attack), losses: fallen.attack };
  const garrison =
    guards > 0 ? { ...noUnits(), colossus: guards } : addUnits(to.units, fallen.defense);
  const defense = { player: defender, units: garrison, losses: fallen.defense };

  if (attackerWins) {
    const { feats } = state;
    if (defender === null) {
      if (to.guardian >= RULES.strongGuardian) feats.guardians++;
    } else {
      feats.wins++;
      if (to.ring < 2) feats.centerWins++;
      if (state.players[defender].dominion > state.players[attacker].dominion) feats.upsets++;
    }
  } else {
    from.units = addUnits(from.units, units);
    if (defender !== null) state.players[defender].stands++;
  }
  if (guards === 0) state.feats.kills += countUnits(defense.losses);

  const winner = attackerWins ? attacker : defender;
  const spoils =
    attackerWins && state.players[attacker].faction === "baal" ? FACTIONS.baal.plunder : 0;
  state.players[attacker].souls += spoils;
  const cards =
    winner !== null && defender !== null
      ? draw(state, state.players[winner], levelsOf(state, winner, "arena") * RULES.arenaCards)
      : 0;
  // Las rondas pesan mucho, y solo se enseñan las de la última batalla.
  for (const event of state.events) if (event.type === "battle") event.rounds = [];
  emit(state, {
    type: "battle",
    sector: to.id,
    attack,
    defense,
    attackerWins,
    guards,
    rounds,
    spoils,
    cards,
  });

  mourn(state, attacker, attack.losses);
  if (defender !== null) reap(state, defender, attack.losses);
  if (defender !== null && guards === 0) {
    mourn(state, defender, defense.losses);
    reap(state, attacker, defense.losses);
  }
  if (attackerWins) occupy(state, to, attacker, units);
}

/** Belcebú cobra por las tropas suyas que mueren, hasta un tope por batalla. */
function mourn(state: GameState, id: PlayerId, losses: Units): void {
  const { soulsPerOwnDeath, soulsPerBattle } = FACTIONS.belcebu;
  const player = state.players[id];
  if (player.faction === "belcebu")
    player.souls += Math.min(countUnits(losses) * soulsPerOwnDeath, soulsPerBattle);
}

/** Segador: almas por las tropas rivales que mueren. */
function reap(state: GameState, id: PlayerId, losses: Units): void {
  const player = state.players[id];
  player.souls += countUnits(losses) * bonusOf(player, "reap");
}
