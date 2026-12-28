import {
  addUnits,
  countUnits,
  neighbors,
  noUnits,
  RING_SIZES,
  subtractUnits,
  weakest,
} from "./board.ts";
import {
  baseStrength,
  cardStrength,
  effectiveCard,
  isDefended,
  levelsOf,
  type Side,
} from "./combat.ts";
import {
  BUILDINGS,
  CARD_IDS,
  CARDS,
  EFFECTS,
  FACTION_IDS,
  FACTIONS,
  isBattleCard,
  RULES,
  TILES,
  UNITS,
} from "./data.ts";
import { recruitCost, richestHand, whyNot } from "./legal.ts";
import { nextRandom, rollDie, shuffle } from "./rng.ts";
import type {
  Action,
  BattleCardId,
  BattleSide,
  BuildingId,
  CardId,
  CardTarget,
  FactionId,
  GameState,
  NewEvent,
  Player,
  PlayerId,
  Result,
  Ring,
  Sector,
  SpinRing,
  Units,
  WheelFace,
} from "./types.ts";

export const STATE_VERSION = 2;
const EVENT_MEMORY = 80;

export interface GameConfig {
  seed: number;
  /** Facción de cada asiento, en orden de turno. */
  factions?: FactionId[];
}

export function createGame({ seed, factions = FACTION_IDS }: GameConfig): GameState {
  if (new Set(factions).size !== 4) throw new Error("Hacen falta cuatro demonios distintos.");
  const rng = { rng: seed >>> 0 };
  const state: GameState = {
    version: STATE_VERSION,
    rng: 0,
    round: 1,
    active: 0,
    actionsLeft: 0,
    passiveUsed: false,
    arenaUsed: false,
    players: factions.map((faction, seat) => ({
      id: seat as PlayerId,
      faction,
      souls: RULES.startingSouls + RULES.seatSouls[seat],
      brimstone: RULES.startingBrimstone,
      dominion: 0,
      hand: [],
      elite: [],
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
    battle: null,
    events: [],
    nextEvent: 1,
    winner: null,
  };
  state.rng = rng.rng;
  state.wheel = drawWheel(state);
  for (const player of state.players) draw(state, player, RULES.startingHand);
  startTurn(state);
  return state;
}

function createSectors(rng: { rng: number }): Sector[] {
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
        units: { imp: 2, hound: 1, colossus: 0 },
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

function perform(state: GameState, action: Action): void {
  const player = state.players[state.active];
  switch (action.type) {
    case "march":
      state.actionsLeft--;
      enter(state, action.from, action.to, action.units);
      return;
    case "recruit": {
      const sector = state.sectors[action.sector];
      state.actionsLeft--;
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
      state.actionsLeft--;
      player.brimstone -= UNITS[action.unit].training;
      player.elite.push(action.unit);
      emit(state, { type: "train", player: player.id, unit: action.unit });
      return;
    case "card":
      playCard(state, player, action.card, action.target ?? {});
      return;
    case "offering":
      state.actionsLeft--;
      emit(state, {
        type: "offering",
        player: player.id,
        cards: draw(state, player, RULES.offeringCards),
      });
      return;
    case "burn":
      discardCard(state, player, action.card);
      player[action.gain] += RULES.burnGain;
      emit(state, { type: "burn", player: player.id, card: action.card, gain: action.gain });
      return;
    case "twist":
      player.souls += FACTIONS.leviatan.twistSouls;
      state.passiveUsed = true;
      rotate(state, action.ring, action.spin, player.id, "passive");
      return;
    case "battleCard":
      chooseBattleCard(state, action.card);
      return;
    case "endTurn":
      endTurn(state);
  }
}

/** Levanta un edificio o le sube un nivel: cuesta lo mismo. */
function raise(state: GameState, player: Player, sector: Sector, building: BuildingId): void {
  state.actionsLeft--;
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

function removeFromHand(player: Player, card: CardId): void {
  player.hand.splice(player.hand.indexOf(card), 1);
}

function discardCard(state: GameState, player: Player, card: CardId): void {
  removeFromHand(player, card);
  state.discard.push(card);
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
export function harvestOf(state: Pick<GameState, "sectors" | "players">, id: PlayerId) {
  const player = state.players[id];
  const gain = { souls: 0, brimstone: 0, cards: 1, dominion: 0 };
  for (const sector of state.sectors) {
    if (sector.owner !== id) continue;
    if (sector.terrain === "citadel") {
      gain.souls += RULES.citadelSouls;
      gain.brimstone += RULES.citadelBrimstone;
    }
    if (sector.terrain === "throne") gain.dominion += RULES.throneDominion;
    if (sector.terrain === "ruins") gain.cards += sector.yield;
    const mined = sector.yield * (sector.building === "mine" ? 1 + sector.level : 1);
    if (sector.terrain === "souls" || sector.terrain === "bones") gain.souls += mined;
    if (sector.terrain === "brimstone" || sector.terrain === "crater") gain.brimstone += mined;
    if (sector.building === "altar" || sector.building === "pandemonium")
      gain.dominion += sector.level;
  }
  if (player.faction === "mammon") {
    gain.souls += FACTIONS.mammon.souls;
    gain.brimstone += FACTIONS.mammon.brimstone;
  }
  return gain;
}

function startTurn(state: GameState): void {
  const player = state.players[state.active];
  const gain = harvestOf(state, player.id);
  state.actionsLeft = RULES.actionsPerTurn;
  state.passiveUsed = false;
  state.arenaUsed = false;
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
}

function endTurn(state: GameState): void {
  if (state.active < 3) {
    state.active = (state.active + 1) as PlayerId;
    startTurn(state);
    return;
  }
  rotate(state, state.wheel.ring, state.wheel.spin, null, "wheel");
  state.wheel = drawWheel(state);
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
  emit(state, { type: "rotate", ring, steps, player, cause });
}

// --- Cartas ---

function playCard(state: GameState, player: Player, card: CardId, target: CardTarget): void {
  const spec = CARDS[card];
  player[spec.resource] -= spec.cost;
  if (spec.kind !== "turn") state.actionsLeft--;
  emit(state, { type: "card", player: player.id, card });

  discardCard(state, player, card);

  const sector = state.sectors[target.sector ?? 0];
  const other = state.sectors[target.sector2 ?? 0];
  switch (card) {
    case "frenzy":
      state.actionsLeft++;
      return;
    case "tithe":
      for (const rival of state.players) {
        if (rival.id === player.id) continue;
        const taken = Math.min(EFFECTS.tithePerRival, rival.souls);
        rival.souls -= taken;
        player.souls += taken;
      }
      return;
    case "alchemy":
      player.brimstone += EFFECTS.alchemyBrimstone;
      return;
    case "eye":
      draw(state, player, EFFECTS.eyeCards);
      return;
    case "thief": {
      const from = richestHand(state);
      if (from === null) return;
      const { hand } = state.players[from];
      const [stolen] = hand.splice(Math.floor(nextRandom(state) * hand.length), 1);
      player.hand.push(stolen);
      emit(state, { type: "steal", player: player.id, from });
      return;
    }
    case "bribe":
      sector.revealed = true;
      sector.guardian = 0;
      emit(state, { type: "bribe", player: player.id, sector: sector.id });
      return;
    case "horde": {
      const units = { ...noUnits(), imp: EFFECTS.hordeImps };
      sector.units = addUnits(sector.units, units);
      emit(state, { type: "recruit", player: player.id, sector: sector.id, units });
      return;
    }
    case "plague": {
      const victim = sector.owner;
      if (victim === null) return;
      const units = weakest(sector.units, 1);
      sector.units = subtractUnits(sector.units, units);
      mourn(state, victim, units);
      emit(state, { type: "plague", player: player.id, sector: sector.id, victim, units });
      return;
    }
    case "clock":
      state.wheel = {
        ring: target.ring as SpinRing,
        spin: (target.steps as number) > 0 ? 1 : -1,
      };
      emit(state, { type: "wheel", player: player.id, ...state.wheel });
      return;
    case "maelstrom":
      for (const ring of [1, 2, 3] as const)
        rotate(state, ring, ring === 2 ? -1 : 1, player.id, "card");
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
      rotate(state, target.ring as SpinRing, target.steps as number, player.id, "card");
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
      [sector.index, other.index] = [other.index, sector.index];
      emit(state, { type: "fault", player: player.id, sectors: [sector.id, other.id] });
      return;
    case "rift":
      enter(state, sector.id, other.id, { ...sector.units });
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
  const defender = to.owner;
  state.battle = {
    attacker,
    defender,
    from: fromId,
    to: toId,
    units,
    step: "attacker",
    attackCard: null,
  };
  if (!state.players[attacker].hand.some(isBattleCard)) chooseBattleCard(state, null);
}

function occupy(state: GameState, sector: Sector, player: PlayerId, units: Units): void {
  const previous = sector.owner;
  sector.units = previous === player ? addUnits(sector.units, units) : { ...units };
  sector.guardian = 0;
  if (previous === player) return;
  sector.owner = player;
  emit(state, { type: "capture", player, sector: sector.id, previous });
}

function chooseBattleCard(state: GameState, card: BattleCardId | null): void {
  const { battle } = state;
  if (!battle) return;
  if (battle.step === "attacker") {
    battle.attackCard = card;
    if (battle.defender !== null && state.players[battle.defender].hand.length > 0) {
      battle.step = "defender";
      return;
    }
    resolveBattle(state, null);
    return;
  }
  resolveBattle(state, card);
}

function rollFor(state: GameState, own: BattleCardId | null, rival: BattleCardId | null) {
  const dice = own === "loaded" ? [rollDie(state), rollDie(state)] : [rollDie(state)];
  return { dice, die: rival === "curse" ? 1 : Math.max(...dice) };
}

function resolveBattle(state: GameState, defenseCard: BattleCardId | null): void {
  const { battle } = state;
  if (!battle) return;
  state.battle = null;
  const { attacker, defender, attackCard, units } = battle;
  const from = state.sectors[battle.from];
  const to = state.sectors[battle.to];

  for (const [id, card] of [
    [attacker, attackCard],
    [defender, defenseCard],
  ] as const) {
    if (id === null || card === null) continue;
    state.players[id].souls -= CARDS[card].cost;
    discardCard(state, state.players[id], card);
  }

  const attackEffect = effectiveCard(attackCard, defenseCard);
  const defenseEffect = effectiveCard(defenseCard, attackCard);
  const side = (
    stance: Side,
    player: PlayerId | null,
    army: Units,
    card: BattleCardId | null,
    own: BattleCardId | null,
    rival: BattleCardId | null,
  ): BattleSide => {
    const { dice, die } = rollFor(state, own, rival);
    const base = baseStrength(state, stance, player, army, to);
    return {
      player,
      units: { ...army },
      base,
      dice,
      die,
      card,
      total: base + die + cardStrength(own, stance, army),
      losses: noUnits(),
    };
  };
  const attack = side("attack", attacker, units, attackCard, attackEffect, defenseEffect);
  const defense = side("defense", defender, to.units, defenseCard, defenseEffect, attackEffect);

  const attackerWins = attack.total > defense.total;
  const [winner, loser] = attackerWins ? [attack, defense] : [defense, attack];
  const [winnerCard, loserCard] = attackerWins
    ? [attackEffect, defenseEffect]
    : [defenseEffect, attackEffect];
  const pyrrhic = Math.abs(attack.total - defense.total) <= RULES.pyrrhicMargin;
  if (pyrrhic && winnerCard !== "fodder" && countUnits(winner.units) > 1)
    winner.losses = weakest(winner.units, 1);
  if (loserCard !== "fodder")
    loser.losses =
      winnerCard === "carnage"
        ? { ...loser.units }
        : weakest(loser.units, Math.ceil(countUnits(loser.units) / 2));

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

  let dominion = 0;
  if (attackerWins && defender !== null) {
    const glory = state.arenaUsed ? 0 : levelsOf(state, attacker, "arena");
    dominion = RULES.battleDominion + glory;
    if (glory > 0) state.arenaUsed = true;
  }
  emit(state, { type: "battle", sector: to.id, attack, defense, attackerWins, retreat, dominion });

  for (const { player, losses } of [attack, defense])
    if (player !== null) mourn(state, player, losses);
  if (winnerCard === "spoils" && winner.player !== null)
    state.players[winner.player].souls += EFFECTS.spoilsSouls;

  if (attackerWins) {
    const victor = state.players[attacker];
    victor.dominion += dominion;
    if (victor.faction === "baal") victor.souls += FACTIONS.baal.plunder;
    occupy(state, to, attacker, subtractUnits(units, attack.losses));
  }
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
