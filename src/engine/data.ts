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
  battleDominion: 1,
  offeringCards: 2,
  burnGain: 1,
  bastionDefense: [0, 3, 5],
  /** Almas que rebaja un Portal de nivel II en cada Cerbero y cada Coloso. */
  portalDiscount: 1,
  awakenedGuardian: 3,
  throneGuardian: 7,
  /** El ganador pierde una tropa si gana por esta diferencia o menos. */
  pyrrhicMargin: 2,
} as const;

export const UNIT_TYPES: UnitType[] = ["imp", "hound", "colossus"];
/** `damage` es lo que suma cada tropa en batalla. Las bajas empiezan por la tropa más débil. */
export const UNITS: Record<UnitType, { damage: number; cost: number; training: number }> = {
  imp: { damage: 1, cost: 1, training: 3 },
  hound: { damage: 2, cost: 3, training: 3 },
  colossus: { damage: 4, cost: 6, training: 4 },
};

/**
 * `cost` es el azufre de construirlo y también el de mejorarlo. `terrains` son los terrenos que
 * lo admiten; `null` es cualquiera. Los que dan algo por nivel dan 1 con cada uno.
 */
export const BUILDINGS: Record<
  BuildingId,
  { cost: number; terrains: Terrain[] | null; special: boolean }
> = {
  mine: { cost: 3, terrains: ["souls", "brimstone"], special: false },
  bastion: { cost: 2, terrains: null, special: false },
  portal: { cost: 2, terrains: null, special: false },
  altar: { cost: 3, terrains: ["ruins"], special: true },
  arena: { cost: 3, terrains: ["bones"], special: true },
  forge: { cost: 3, terrains: ["crater"], special: true },
  pandemonium: { cost: 4, terrains: ["throne"], special: true },
};
export const BUILDING_IDS = Object.keys(BUILDINGS) as BuildingId[];

export const FACTION_IDS: FactionId[] = ["baal", "mammon", "belcebu", "leviatan"];
export const FACTIONS = {
  baal: { attack: 1, plunder: 1 },
  mammon: { souls: 1, brimstone: 1 },
  belcebu: { soulsPerOwnDeath: 1 },
  leviatan: { twistSouls: 1 },
} as const;

export type CardKind = "battle" | "turn" | "cataclysm";
/** A qué se apunta una carta: nada, un giro, un sector o dos sectores. */
export type CardAim = "none" | "spin" | "sector" | "pair";
interface CardSpec {
  kind: CardKind;
  cost: number;
  resource: Resource;
  copies: number;
  aim: CardAim;
}
const battle = (cost: number, copies: number): CardSpec => ({
  kind: "battle",
  cost,
  resource: "souls",
  copies,
  aim: "none",
});
const turn = (cost: number, copies: number, aim: CardAim = "none"): CardSpec => ({
  kind: "turn",
  cost,
  resource: "souls",
  copies,
  aim,
});
const cataclysm = (cost: number, copies: number, aim: CardAim): CardSpec => ({
  kind: "cataclysm",
  cost,
  resource: "brimstone",
  copies,
  aim,
});

export const CARDS: Record<CardId, CardSpec> = {
  fury: battle(1, 3),
  smash: battle(3, 2),
  loaded: battle(1, 2),
  fodder: battle(1, 2),
  curse: battle(2, 2),
  ambush: battle(1, 2),
  stampede: battle(1, 2),
  swarm: battle(1, 2),
  carnage: battle(1, 2),
  spoils: battle(0, 2),
  silence: battle(1, 2),
  frenzy: turn(2, 2),
  tithe: turn(0, 2),
  alchemy: turn(1, 2),
  eye: turn(1, 2),
  thief: turn(1, 2),
  bribe: turn(1, 2, "sector"),
  horde: turn(1, 2, "sector"),
  plague: turn(2, 2, "sector"),
  gear: cataclysm(1, 3, "spin"),
  vortex: cataclysm(2, 2, "spin"),
  quake: cataclysm(2, 2, "sector"),
  fault: cataclysm(2, 2, "pair"),
  rift: cataclysm(2, 2, "pair"),
  clock: cataclysm(1, 2, "spin"),
  maelstrom: cataclysm(2, 2, "none"),
  eruption: cataclysm(2, 2, "sector"),
  defile: cataclysm(2, 2, "sector"),
  awaken: cataclysm(1, 2, "sector"),
};
export const CARD_IDS = Object.keys(CARDS) as CardId[];

export const EFFECTS = {
  /** Lo que suma en batalla una tropa de nivel II: por ejército, y por Coloso en su caso. */
  elite: 1,
  fury: 2,
  smash: 4,
  ambush: 3,
  stampedePerHound: 2,
  swarmPerImp: 1,
  carnage: 1,
  spoilsSouls: 3,
  tithePerRival: 1,
  alchemyBrimstone: 3,
  eyeCards: 2,
  hordeImps: 2,
  vortexSteps: 3,
  eruption: 1,
} as const;

/** Pasos que puede girar una carta de giro. */
export const spinLimit = (card: CardId | null) => (card === "vortex" ? EFFECTS.vortexSteps : 1);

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
    { terrain: "bones", yield: 1, guardian: 3 },
  ],
  2: [
    { terrain: "souls", yield: 2, guardian: 1 },
    { terrain: "souls", yield: 3, guardian: 3 },
    { terrain: "brimstone", yield: 2, guardian: 1 },
    { terrain: "brimstone", yield: 3, guardian: 3 },
    { terrain: "ruins", yield: 1, guardian: 2 },
    { terrain: "bones", yield: 1, guardian: 2 },
    { terrain: "crater", yield: 1, guardian: 2 },
    { terrain: "crater", yield: 1, guardian: 2 },
  ],
  3: [
    { terrain: "souls", yield: 2, guardian: 0 },
    { terrain: "souls", yield: 1, guardian: 0 },
    { terrain: "brimstone", yield: 2, guardian: 0 },
    { terrain: "brimstone", yield: 1, guardian: 0 },
  ],
};
