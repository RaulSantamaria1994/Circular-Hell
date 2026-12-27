import {
  addUnits,
  countUnits,
  neighbors,
  noUnits,
  RING_SIZES,
  subtractUnits,
  weakest,
} from "./board.ts";
import { baseStrength, cardStrength, isDefended } from "./combat.ts";
import {
  BUILDINGS,
  CARD_IDS,
  CARDS,
  EFFECTS,
  FACTION_IDS,
  FACTIONS,
  isBattleCard,
  isUpgrade,
  RULES,
  TILES,
} from "./data.ts";
import { recruitCost, whyNot } from "./legal.ts";
import { rollDie, shuffle } from "./rng.ts";
import type {
  Action,
  BattleCardId,
  BattleSide,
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

export const STATE_VERSION = 1;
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
    players: factions.map((faction, seat) => ({
      id: seat as PlayerId,
      faction,
      souls: RULES.startingSouls + RULES.seatSouls[seat],
      brimstone: RULES.startingBrimstone,
      dominion: 0,
      hand: [],
      upgrades: [],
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
      player.souls -= recruitCost(state, player.id, action.units);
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
      state.actionsLeft--;
      player.brimstone -= BUILDINGS[action.building].cost;
      state.sectors[action.sector].building = action.building;
      emit(state, {
        type: "build",
        player: player.id,
        sector: action.sector,
        building: action.building,
      });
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
    if (sector.terrain === "souls" || sector.terrain === "brimstone") {
      gain[sector.terrain] += sector.yield;
      if (sector.building === "mine")
        gain[sector.terrain] +=
          sector.yield + (player.upgrades.includes("veins") ? EFFECTS.veins : 0);
    }
    if (sector.building === "altar") {
      gain.dominion += RULES.altarDominion;
      if (player.upgrades.includes("blood")) gain.souls += EFFECTS.bloodSouls;
    }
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

  if (isUpgrade(card)) {
    removeFromHand(player, card);
    player.upgrades.push(card);
    player.dominion += RULES.upgradeDominion;
    return;
  }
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
    case "gear":
    case "vortex":
      rotate(state, target.ring as SpinRing, target.steps as number, player.id, "card");
      return;
    case "quake": {
      const { building } = sector;
      sector.building = null;
      if (building) emit(state, { type: "quake", player: player.id, sector: sector.id, building });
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

  const side = (
    player: PlayerId | null,
    army: Units,
    base: number,
    own: BattleCardId | null,
    rival: BattleCardId | null,
  ): BattleSide => {
    const { dice, die } = rollFor(state, own, rival);
    return {
      player,
      units: { ...army },
      base,
      dice,
      die,
      card: own,
      total: base + die + cardStrength(own),
      losses: noUnits(),
    };
  };
  const attack = side(
    attacker,
    units,
    baseStrength(state, "attack", attacker, units, to),
    attackCard,
    defenseCard,
  );
  const defense = side(
    defender,
    to.units,
    baseStrength(state, "defense", defender, to.units, to),
    defenseCard,
    attackCard,
  );

  const attackerWins = attack.total > defense.total;
  const [winner, loser] = attackerWins ? [attack, defense] : [defense, attack];
  const pyrrhic = Math.abs(attack.total - defense.total) <= RULES.pyrrhicMargin;
  if (pyrrhic && winner.card !== "fodder" && countUnits(winner.units) > 1)
    winner.losses = weakest(winner.units, 1);
  if (loser.card !== "fodder")
    loser.losses = weakest(loser.units, Math.ceil(countUnits(loser.units) / 2));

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

  emit(state, { type: "battle", sector: to.id, attack, defense, attackerWins, retreat });

  for (const { player, losses } of [attack, defense])
    if (player !== null && state.players[player].faction === "belcebu")
      state.players[player].souls += countUnits(losses) * FACTIONS.belcebu.soulsPerOwnDeath;

  if (attackerWins) {
    const victor = state.players[attacker];
    if (defender !== null) victor.dominion += RULES.battleDominion;
    if (victor.faction === "baal") victor.souls += FACTIONS.baal.plunder;
    occupy(state, to, attacker, subtractUnits(units, attack.losses));
  }
}

/** Sector propio vecino con más hueco. */
function findRefuge(state: GameState, sector: Sector, owner: PlayerId): Sector | undefined {
  return neighbors(state, sector)
    .filter((s) => s.owner === owner)
    .sort((a, b) => countUnits(a.units) - countUnits(b.units) || a.id - b.id)[0];
}
