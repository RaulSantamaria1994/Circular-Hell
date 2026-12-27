import type {
  BattleCardId,
  BuildingId,
  CardId,
  CataclysmId,
  FactionId,
  Resource,
  Terrain,
  TurnCardId,
  UnitType,
  UpgradeId,
} from "./types.ts";

/** Todos los valores del juego. `docs/REGLAS.md` dice los mismos. */
export const RULES = {
  dominionGoal: 16,
  maxRounds: 10,
  actionsPerTurn: 3,
  stackLimit: 5,
  handLimit: 6,
  startingHand: 3,
  startingSouls: 3,
  startingBrimstone: 3,
  /** Almas extra según el orden de turno, para compensar a quien juega después. */
  seatSouls: [0, 1, 1, 2],
  citadelSouls: 3,
  citadelBrimstone: 2,
  throneDominion: 2,
  altarDominion: 1,
  battleDominion: 1,
  upgradeDominion: 1,
  offeringCards: 2,
  burnGain: 1,
  bastionDefense: 3,
  throneGuardian: 7,
  /** El ganador pierde una tropa si gana por esta diferencia o menos. */
  pyrrhicMargin: 2,
} as const;

export const UNIT_TYPES: UnitType[] = ["imp", "hound", "colossus"];
/** `damage` es lo que suma cada tropa en batalla. Las bajas empiezan por la tropa más débil. */
export const UNITS: Record<UnitType, { damage: number; cost: number }> = {
  imp: { damage: 1, cost: 1 },
  hound: { damage: 2, cost: 3 },
  colossus: { damage: 4, cost: 6 },
};

export const BUILDINGS: Record<BuildingId, { cost: number }> = {
  mine: { cost: 3 },
  bastion: { cost: 2 },
  portal: { cost: 2 },
  altar: { cost: 4 },
};
export const BUILDING_IDS = Object.keys(BUILDINGS) as BuildingId[];

export const FACTION_IDS: FactionId[] = ["baal", "mammon", "belcebu", "leviatan"];
export const FACTIONS = {
  baal: { attack: 1, plunder: 1 },
  mammon: { souls: 1, brimstone: 1 },
  belcebu: { soulsPerOwnDeath: 1 },
  leviatan: { twistSouls: 1 },
} as const;

export type CardKind = "upgrade" | "battle" | "turn" | "cataclysm";
interface CardSpec {
  kind: CardKind;
  cost: number;
  resource: Resource;
  copies: number;
}
const upgrade = (cost: number): CardSpec => ({
  kind: "upgrade",
  cost,
  resource: "brimstone",
  copies: 2,
});
const battle = (cost: number, copies: number): CardSpec => ({
  kind: "battle",
  cost,
  resource: "souls",
  copies,
});
const turn = (cost: number, copies: number): CardSpec => ({
  kind: "turn",
  cost,
  resource: "souls",
  copies,
});
const cataclysm = (cost: number, copies: number): CardSpec => ({
  kind: "cataclysm",
  cost,
  resource: "brimstone",
  copies,
});

export const CARDS: Record<CardId, CardSpec> = {
  claws: upgrade(3),
  fangs: upgrade(3),
  obsidian: upgrade(4),
  wings: upgrade(3),
  veins: upgrade(4),
  walls: upgrade(2),
  gates: upgrade(3),
  blood: upgrade(3),
  fury: battle(1, 5),
  smash: battle(3, 3),
  loaded: battle(1, 3),
  fodder: battle(1, 2),
  curse: battle(2, 2),
  frenzy: turn(2, 3),
  tithe: turn(0, 2),
  gear: cataclysm(1, 6),
  vortex: cataclysm(2, 3),
  quake: cataclysm(2, 2),
  fault: cataclysm(2, 2),
  rift: cataclysm(2, 3),
};
export const CARD_IDS = Object.keys(CARDS) as CardId[];

export const EFFECTS = {
  fury: 2,
  smash: 4,
  claws: 1,
  fangs: 1,
  obsidianPerColossus: 1,
  walls: 2,
  gatesDiscount: 1,
  veins: 1,
  bloodSouls: 2,
  tithePerRival: 1,
  gearSteps: 1,
  vortexSteps: 3,
} as const;

export const isUpgrade = (id: CardId): id is UpgradeId => CARDS[id].kind === "upgrade";
export const isBattleCard = (id: CardId | null): id is BattleCardId =>
  id !== null && CARDS[id].kind === "battle";
export const isTurnCard = (id: CardId): id is TurnCardId => CARDS[id].kind === "turn";
export const isCataclysm = (id: CardId): id is CataclysmId => CARDS[id].kind === "cataclysm";

interface Tile {
  terrain: Terrain;
  yield: number;
  guardian: number;
}
/** Losetas ocultas de cada anillo: terreno, producción y fuerza del guardián. */
export const TILES: Record<1 | 2 | 3, Tile[]> = {
  1: [
    { terrain: "souls", yield: 4, guardian: 4 },
    { terrain: "brimstone", yield: 4, guardian: 4 },
    { terrain: "ruins", yield: 1, guardian: 3 },
    { terrain: "ruins", yield: 1, guardian: 3 },
  ],
  2: [
    { terrain: "souls", yield: 2, guardian: 1 },
    { terrain: "souls", yield: 2, guardian: 2 },
    { terrain: "souls", yield: 3, guardian: 3 },
    { terrain: "brimstone", yield: 2, guardian: 1 },
    { terrain: "brimstone", yield: 2, guardian: 2 },
    { terrain: "brimstone", yield: 3, guardian: 3 },
    { terrain: "ruins", yield: 1, guardian: 2 },
    { terrain: "ruins", yield: 1, guardian: 2 },
  ],
  3: [
    { terrain: "souls", yield: 2, guardian: 0 },
    { terrain: "souls", yield: 1, guardian: 0 },
    { terrain: "brimstone", yield: 2, guardian: 0 },
    { terrain: "brimstone", yield: 1, guardian: 0 },
  ],
};
