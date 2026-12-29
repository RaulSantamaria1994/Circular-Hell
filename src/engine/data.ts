import type {
  BattleCardId,
  BuildingId,
  CardId,
  CataclysmId,
  FactionId,
  MissionId,
  Requirement,
  Resource,
  SpinRing,
  TechBranch,
  Terrain,
  TurnCardId,
  UnitType,
} from "./types.ts";

/** Todos los valores del juego. `docs/REGLAS.md` dice los mismos. */
export const RULES = {
  dominionGoal: 26,
  maxRounds: 15,
  actionsPerTurn: 3,
  stackLimit: 5,
  handLimit: 6,
  startingHand: 3,
  startingSouls: 3,
  startingBrimstone: 3,
  /** Almas extra según el orden de turno, para compensar a quien juega después. */
  seatSouls: [0, 1, 1, 2],
  citadelSouls: 3,
  citadelBrimstone: 1,
  throneDominion: 2,
  publicMissions: 3,
  secretMissions: 2,
  techCost: [3, 4, 6],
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
  /** Lo que suma cada nivel de un edificio que no sea Bastión al ejército que defiende su sector. */
  buildingDefense: 2,
  /** Fuerza mínima del guardián que cuenta para una misión. */
  strongGuardian: 3,
  offeringCards: 2,
  burnGain: 1,
  bastionDefense: [0, 4, 6],
  /** Lo que suma cada Bastión, por nivel, al defender los sectores vecinos de su dueño. */
  bastionReach: [0, 2, 3],
  /** Almas que rebaja un Portal de nivel II en cada Cerbero y cada Coloso. */
  portalDiscount: 1,
  awakenedGuardian: 3,
  throneGuardian: 7,
  /** El ganador pierde una tropa si gana por esta diferencia o menos. */
  pyrrhicMargin: 2,
} as const;

export const TECH_BRANCHES: TechBranch[] = ["war", "industry", "abyss"];

/** De la más débil a la más fuerte, que es el orden de las bajas. */
export const UNIT_TYPES: UnitType[] = ["imp", "hound", "wraith", "reaver", "colossus", "champion"];
interface UnitSpec {
  /** Lo que suma cada tropa en batalla. */
  damage: number;
  cost: number;
  /** Azufre para mejorarla a nivel II, o `null` si no se mejora. */
  training: number | null;
  tech: Requirement | null;
}
export const UNITS: Record<UnitType, UnitSpec> = {
  imp: { damage: 1, cost: 1, training: 3, tech: null },
  hound: { damage: 2, cost: 3, training: 3, tech: null },
  wraith: { damage: 3, cost: 3, training: null, tech: { branch: "abyss", level: 2 } },
  reaver: { damage: 3, cost: 4, training: null, tech: { branch: "war", level: 2 } },
  colossus: { damage: 4, cost: 6, training: 4, tech: null },
  champion: { damage: 5, cost: 7, training: null, tech: { branch: null, level: 3 } },
};

/**
 * `cost` es el azufre de construirlo y también el de mejorarlo. `terrains` son los terrenos que
 * lo admiten; `null` es cualquiera. La tecnología solo hace falta para construirlo.
 */
export const BUILDINGS: Record<
  BuildingId,
  { cost: number; terrains: Terrain[] | null; special: boolean; tech: Requirement | null }
> = {
  mine: { cost: 2, terrains: ["souls", "brimstone"], special: false, tech: null },
  bastion: { cost: 2, terrains: null, special: false, tech: null },
  portal: { cost: 2, terrains: null, special: false, tech: null },
  altar: { cost: 2, terrains: ["ruins"], special: true, tech: { branch: "abyss", level: 1 } },
  arena: { cost: 2, terrains: ["bones"], special: true, tech: { branch: "war", level: 1 } },
  forge: { cost: 2, terrains: ["crater"], special: true, tech: { branch: "industry", level: 1 } },
  pandemonium: {
    cost: 3,
    terrains: ["throne"],
    special: true,
    tech: { branch: "industry", level: 2 },
  },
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
  giants: { dominion: 3, target: 3 },
  elites: { dominion: 3, target: 2 },
  veterans: { dominion: 2, target: 2 },
  scholar: { dominion: 3, target: 5 },
  master: { dominion: 3, target: 3 },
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
  baal: { attack: 1, plunder: 1 },
  mammon: { brimstone: 1, burn: 1 },
  belcebu: { soulsPerOwnDeath: 1 },
  leviatan: { twistSouls: 1 },
} as const;

/** Lo que hace la unidad propia de cada demonio. */
export const CHAMPIONS = { baalAttack: 2, mammonSouls: 3, belcebuImps: 1 } as const;
/** Tropas de más que mata un ejército vencedor con Verdugos. */
export const REAVER_KILLS = 1;

/** Lo que da quemar una carta. */
export const burnGain = (faction: FactionId) =>
  RULES.burnGain + (faction === "mammon" ? FACTIONS.mammon.burn : 0);

export type CardKind = "battle" | "turn" | "cataclysm";
/** A qué se apunta una carta: nada, un anillo y su giro, solo el sentido, un sector o dos. */
export type CardAim = "none" | "spin" | "sense" | "sector" | "pair";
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
  rescue: battle(1, 2),
  revenge: battle(1, 2),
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
  surge: cataclysm(2, 2, "spin"),
  quake: cataclysm(2, 2, "sector"),
  fault: cataclysm(2, 2, "pair"),
  rift: cataclysm(2, 2, "pair"),
  clock: cataclysm(1, 2, "spin"),
  maelstrom: cataclysm(1, 2, "sense"),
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
  ambush: 4,
  rescuePerArmy: 3,
  stampedePerHound: 2,
  swarmPerImp: 1,
  carnage: 1,
  spoilsSouls: 3,
  tithePerRival: 1,
  alchemyBrimstone: 3,
  eyeCards: 2,
  hordeImps: 2,
  vortexSteps: 3,
  surgeActions: 1,
  clockCards: 2,
  eruption: 1,
} as const;

/** Pasos que puede girar una carta de giro. */
export const spinLimit = (card: CardId | null) => (card === "vortex" ? EFFECTS.vortexSteps : 1);

/** Lo que gira cada anillo con una carta de giro. */
export function spinsOf(card: CardId, ring: SpinRing, steps: number): [SpinRing, number][] {
  if (CARDS[card].aim !== "sense") return [[ring, steps]];
  return [
    [1, steps],
    [2, -steps],
    [3, steps],
  ];
}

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
