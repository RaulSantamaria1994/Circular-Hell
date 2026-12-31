import type {
  Action,
  BuildingId,
  CardId,
  FactionId,
  MissionId,
  PowerId,
  Resource,
  SinId,
  Terrain,
  UnitType,
} from "./types.ts";

/** Todos los valores del juego. `docs/REGLAS.md` dice los mismos. */
export const RULES = {
  dominionGoal: 20,
  maxRounds: 15,
  actionsPerTurn: 3,
  stackLimit: 5,
  handLimit: 6,
  startingHand: 1,
  startingSouls: 3,
  startingBrimstone: 3,
  /** Almas extra según el orden de turno, para compensar a quien juega después. */
  seatSouls: [0, 1, 1, 2],
  citadelSouls: 3,
  citadelBrimstone: 1,
  throneDominion: 2,
  publicMissions: 3,
  secretMissions: 2,
  /** Poderes que hay a la vista mientras queden. */
  tablePowers: 9,
  /** Azufre que cuesta el primer poder, y lo que sube por cada uno que ya se tiene. */
  powerCost: 4,
  powerStep: 1,
  /** Misiones que se cumplen por turno: sin Pandemónium y con cada nivel. */
  claimsPerTurn: [1, 1, 2],
  /** Misiones secretas de más por nivel de Altar. */
  altarMissions: 1,
  /** Acciones de más por turno con un Pandemónium. */
  pandemoniumActions: 1,
  /** Lo que cada nivel de Mina suma a la producción del sector. */
  mineYield: 2,
  /** Cartas por nivel de Coliseo en cada victoria contra otro demonio, al atacar o al defender. */
  arenaCards: 1,
  battleRounds: 3,
  /** Defensas por nivel que da un edificio al ejército de su sector, solo en la primera ronda. */
  buildingDefense: 1,
  /** Defensas por nivel que da un Bastión a su sector en cada ronda. */
  bastionDefense: 1,
  /** Dados por nivel con los que lucha un Bastión sin tropas. */
  bastionGuards: 2,
  /** Fuerza mínima del guardián que cuenta para una misión. */
  strongGuardian: 3,
  /** Lo que cuesta comprar una carta. */
  cardCost: { souls: 1, brimstone: 1 },
  /** Almas que rebaja un Portal de nivel II en cada tropa. */
  portalDiscount: 1,
  /** Almas que recibe cada pecado que nadie elige en una ronda. */
  sinSouls: 1,
  /** Almas que cuesta usar el pecado de un rival, y que recibe él. */
  sinPrice: 2,
  awakenedGuardian: 3,
  throneGuardian: 3,
} as const;

export const UNIT_TYPES: UnitType[] = ["imp", "colossus", "hound"];
/** `cost` son almas. */
export const UNITS: Record<UnitType, { cost: number }> = {
  imp: { cost: 2 },
  colossus: { cost: 2 },
  hound: { cost: 2 },
};

interface PowerSpec {
  /** La tropa cuyo dado mejora. */
  elite?: UnitType;
  /** Lo que deja hacer sin gastar acción: siempre o, con `once`, la primera vez de cada turno. */
  frees?: Action["type"][];
  once?: true;
  /** Lo que añade a cada cosecha. */
  souls?: number;
  brimstone?: number;
  cards?: number;
  /** Misiones secretas de más. */
  missions?: number;
  /** Dados fallados que se vuelven a tirar en cada ronda de batalla. */
  rerolls?: number;
  /** Escudos de más en la primera ronda para las tropas que defienden. */
  walls?: number;
  /** Almas por cada tropa rival muerta. */
  reap?: number;
}
/** `wings` y `gates` cambian por dónde se marcha y dónde se invoca: lo miran `canReach` y `canRecruitAt`. */
export const POWERS: Record<PowerId, PowerSpec> = {
  imps: { elite: "imp" },
  colossi: { elite: "colossus" },
  hounds: { elite: "hound" },
  haste: { frees: ["march"], once: true },
  levy: { frees: ["recruit"], once: true },
  works: { frees: ["build", "improve"] },
  spells: { frees: ["card"] },
  tithe: { souls: 2 },
  vein: { souls: 1, brimstone: 1 },
  oracle: { cards: 1, souls: 1 },
  whispers: { missions: 1 },
  fury: { rerolls: 1 },
  hide: { walls: 1 },
  reaper: { reap: 1 },
  wings: {},
  gates: {},
};
export const POWER_IDS = Object.keys(POWERS) as PowerId[];

/**
 * `cost` es el azufre de construirlo y también el de mejorarlo. `terrains` son los terrenos que
 * lo admiten; `null` es cualquiera.
 */
export const BUILDINGS: Record<
  BuildingId,
  { cost: number; terrains: Terrain[] | null; special: boolean }
> = {
  mine: { cost: 2, terrains: ["souls", "brimstone"], special: false },
  bastion: { cost: 2, terrains: null, special: false },
  portal: { cost: 2, terrains: null, special: false },
  altar: { cost: 2, terrains: ["ruins"], special: true },
  arena: { cost: 2, terrains: ["bones"], special: true },
  forge: { cost: 2, terrains: ["crater"], special: true },
  pandemonium: { cost: 3, terrains: ["throne"], special: true },
};
export const BUILDING_IDS = Object.keys(BUILDINGS) as BuildingId[];

interface MissionSpec {
  /** Dominio que da. */
  dominion: number;
  /** Cuánto hace falta de lo que mide. */
  target: number;
  /** Recurso que se paga al cumplirla; la cantidad es `target`. */
  pays?: Resource;
  /** Se cumple con lo hecho en el turno, y el progreso se pierde al acabarlo. */
  feat?: true;
}
export const MISSIONS: Record<MissionId, MissionSpec> = {
  lands: { dominion: 3, target: 8 },
  middle: { dominion: 3, target: 4 },
  inner: { dominion: 3, target: 2 },
  column: { dominion: 3, target: 3 },
  court: { dominion: 3, target: 3 },
  wells: { dominion: 2, target: 3 },
  veins: { dominion: 2, target: 3 },
  relics: { dominion: 3, target: 3 },
  builder: { dominion: 2, target: 3 },
  temples: { dominion: 3, target: 2 },
  masters: { dominion: 3, target: 2 },
  host: { dominion: 2, target: 5 },
  legion: { dominion: 2, target: 12 },
  giants: { dominion: 3, target: 5 },
  pack: { dominion: 3, target: 3 },
  pact: { dominion: 2, target: 3 },
  scholar: { dominion: 3, target: 5 },
  master: { dominion: 2, target: 2 },
  soulTribute: { dominion: 2, target: 10, pays: "souls" },
  fireTribute: { dominion: 2, target: 6, pays: "brimstone" },
  rampart: { dominion: 2, target: 2 },
  siege: { dominion: 2, target: 3 },
  conqueror: { dominion: 3, target: 2, feat: true },
  heart: { dominion: 2, target: 1, feat: true },
  rebel: { dominion: 2, target: 1, feat: true },
  slaughter: { dominion: 3, target: 4, feat: true },
  raid: { dominion: 3, target: 1, feat: true },
  spree: { dominion: 2, target: 3, feat: true },
  hunter: { dominion: 2, target: 1, feat: true },
  chaos: { dominion: 2, target: 2, feat: true },
  whirl: { dominion: 2, target: 3, feat: true },
  holdout: { dominion: 3, target: 1, feat: true },
};
export const MISSION_IDS = Object.keys(MISSIONS) as MissionId[];

export const FACTION_IDS: FactionId[] = ["baal", "mammon", "belcebu", "leviatan"];
export const FACTIONS = {
  baal: { plunder: 2 },
  mammon: { brimstone: 1, cardDiscount: 1 },
  belcebu: { soulsPerOwnDeath: 1, soulsPerBattle: 2 },
  leviatan: { twistSouls: 1 },
} as const;

/** `frees` son las acciones que ese pecado deja hacer una vez sin gastar acción. */
export const SINS: Record<
  SinId,
  { frees?: Action["type"][]; claims?: number; brimstone?: number; cards?: number }
> = {
  pride: { claims: 1 },
  greed: { brimstone: 3 },
  lust: { cards: 2 },
  envy: { frees: ["power"] },
  gluttony: { frees: ["recruit"] },
  wrath: { frees: ["march"] },
  sloth: { frees: ["build", "improve"] },
};
export const SIN_IDS = Object.keys(SINS) as SinId[];

/** Lo que paga cada demonio por una carta. */
export const cardPrice = (faction: FactionId): Record<Resource, number> => ({
  souls: RULES.cardCost.souls,
  brimstone: RULES.cardCost.brimstone - (faction === "mammon" ? FACTIONS.mammon.cardDiscount : 0),
});

/** A qué se apunta una carta: un anillo y su giro, solo el sentido, un anillo, un sector, dos o una misión. */
export type CardAim = "spin" | "sense" | "ring" | "sector" | "pair" | "mission";

export const CARDS: Record<CardId, { copies: number; aim: CardAim }> = {
  gear: { copies: 3, aim: "spin" },
  vortex: { copies: 2, aim: "spin" },
  surge: { copies: 2, aim: "spin" },
  quake: { copies: 2, aim: "sector" },
  fault: { copies: 2, aim: "pair" },
  rift: { copies: 2, aim: "pair" },
  clock: { copies: 2, aim: "spin" },
  maelstrom: { copies: 2, aim: "sense" },
  eruption: { copies: 2, aim: "sector" },
  defile: { copies: 2, aim: "sector" },
  awaken: { copies: 2, aim: "sector" },
  chain: { copies: 2, aim: "pair" },
  bridge: { copies: 2, aim: "pair" },
  anchor: { copies: 2, aim: "ring" },
  edict: { copies: 2, aim: "mission" },
  eclipse: { copies: 2, aim: "ring" },
  truce: { copies: 2, aim: "sector" },
  exchange: { copies: 2, aim: "pair" },
};
export const CARD_IDS = Object.keys(CARDS) as CardId[];

export const EFFECTS = {
  vortexSteps: 3,
  surgeActions: 1,
  clockCards: 2,
  eruption: 1,
} as const;

/** Pasos que puede girar una carta de giro. */
export const spinLimit = (card: CardId | null) => (card === "vortex" ? EFFECTS.vortexSteps : 1);

interface Tile {
  terrain: Terrain;
  yield: number;
  guardian: number;
}
/** Losetas ocultas de cada anillo: terreno, producción y fuerza del guardián. */
export const TILES: Record<1 | 2 | 3, Tile[]> = {
  1: [
    { terrain: "souls", yield: 4, guardian: 4 },
    { terrain: "brimstone", yield: 3, guardian: 4 },
    { terrain: "ruins", yield: 1, guardian: 3 },
    { terrain: "bones", yield: 1, guardian: 3 },
  ],
  2: [
    { terrain: "souls", yield: 2, guardian: 1 },
    { terrain: "souls", yield: 3, guardian: 3 },
    { terrain: "brimstone", yield: 1, guardian: 1 },
    { terrain: "brimstone", yield: 2, guardian: 3 },
    { terrain: "ruins", yield: 1, guardian: 2 },
    { terrain: "bones", yield: 1, guardian: 2 },
    { terrain: "crater", yield: 1, guardian: 2 },
    { terrain: "crater", yield: 1, guardian: 2 },
  ],
  3: [
    { terrain: "souls", yield: 2, guardian: 0 },
    { terrain: "souls", yield: 1, guardian: 0 },
    { terrain: "brimstone", yield: 1, guardian: 0 },
    { terrain: "brimstone", yield: 1, guardian: 0 },
  ],
};
