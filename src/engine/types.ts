export type PlayerId = 0 | 1 | 2 | 3;
/** 0 es el trono; 1, 2 y 3 son los anillos interior, medio y exterior. */
export type Ring = 0 | 1 | 2 | 3;
export type SpinRing = 1 | 2 | 3;
/** 1 gira en el sentido del reloj; -1, al contrario. */
export type Spin = 1 | -1;

export type FactionId = "baal" | "mammon" | "belcebu" | "leviatan";
/** `champion` es la unidad propia de cada demonio. */
export type UnitType = "imp" | "hound" | "wraith" | "reaver" | "colossus" | "champion";
export type Units = Record<UnitType, number>;
export type BuildingId =
  "mine" | "bastion" | "portal" | "altar" | "arena" | "forge" | "pandemonium";
export type Terrain = "throne" | "citadel" | "souls" | "brimstone" | "ruins" | "bones" | "crater";
export type Resource = "souls" | "brimstone";

export type TechBranch = "war" | "industry" | "abyss";
/** Tecnología que hace falta. Sin rama, vale cualquiera que llegue a ese nivel. */
export interface Requirement {
  branch: TechBranch | null;
  level: 1 | 2 | 3;
}

/** Misiones que miran cómo está el tablero o el jugador. */
export type StandingMissionId =
  | "lands"
  | "middle"
  | "inner"
  | "column"
  | "court"
  | "wells"
  | "veins"
  | "relics"
  | "builder"
  | "temples"
  | "masters"
  | "host"
  | "legion"
  | "giants"
  | "elites"
  | "veterans"
  | "scholar"
  | "master"
  | "soulTribute"
  | "fireTribute"
  | "rampart"
  | "siege";
/** Misiones que se cumplen con lo hecho en el turno. */
export type FeatMissionId =
  | "conqueror"
  | "heart"
  | "rebel"
  | "slaughter"
  | "raid"
  | "spree"
  | "hunter"
  | "chaos"
  | "whirl"
  | "holdout";
export type MissionId = StandingMissionId | FeatMissionId;

/** Lo que el jugador activo ha hecho en su turno. */
export interface Feats {
  /** Batallas ganadas al atacar a otro demonio. */
  wins: number;
  /** De ellas, las del anillo interior y el Trono. */
  centerWins: number;
  /** De ellas, las ganadas a quien tenía más Dominio. */
  upsets: number;
  /** Tropas rivales muertas. */
  kills: number;
  /** Sectores con edificio arrebatados a un rival. */
  raids: number;
  captures: number;
  /** Guardianes fuertes vencidos. */
  guardians: number;
  /** Cartas jugadas. */
  cards: number;
  /** Pasos girados con cartas o con la habilidad de Leviatán. */
  spins: number;
}

export type CardId =
  | "gear"
  | "vortex"
  | "surge"
  | "quake"
  | "fault"
  | "rift"
  | "clock"
  | "maelstrom"
  | "eruption"
  | "defile"
  | "awaken"
  | "chain"
  | "bridge"
  | "anchor"
  | "edict"
  | "eclipse"
  | "truce"
  | "exchange";

/** Una carta que sigue haciendo efecto hasta el próximo turno de quien la jugó. */
export type Effect = { player: PlayerId } & (
  | { card: "chain" | "bridge"; sectors: [number, number] }
  | { card: "anchor" | "eclipse"; ring: SpinRing }
  | { card: "truce"; sector: number }
);

export interface Sector {
  id: number;
  ring: Ring;
  /** Posición dentro del anillo antes de aplicar el giro. */
  index: number;
  /** `null` en la vista de un jugador mientras el sector está oculto. */
  terrain: Terrain | null;
  yield: number;
  guardian: number;
  revealed: boolean;
  home: PlayerId | null;
  owner: PlayerId | null;
  units: Units;
  building: BuildingId | null;
  /** Nivel del edificio, 1 o 2; 0 si no hay. */
  level: number;
}

export interface Player {
  id: PlayerId;
  faction: FactionId;
  souls: number;
  brimstone: number;
  dominion: number;
  /** En la vista de otro jugador, cada carta oculta es `null`. */
  hand: (CardId | null)[];
  /** Tropas mejoradas a nivel II. */
  elite: UnitType[];
  /** Nivel alcanzado en cada rama. */
  tech: Record<TechBranch, number>;
  /** Ataques de otros demonios rechazados desde el final de su turno anterior. */
  stands: number;
  /** Misiones secretas. En la vista de otro jugador, cada una es `null`. */
  missions: (MissionId | null)[];
}

export interface WheelFace {
  ring: SpinRing;
  spin: Spin;
}

export interface BattleSide {
  player: PlayerId | null;
  units: Units;
  base: number;
  die: number;
  total: number;
  losses: Units;
}

export type GameEvent = { id: number } & (
  | { type: "turn"; player: PlayerId; round: number }
  | {
      type: "harvest";
      player: PlayerId;
      souls: number;
      brimstone: number;
      cards: number;
      dominion: number;
    }
  /** Se ha vuelto atrás: lo último que hizo este jugador ya no vale. */
  | { type: "undo"; player: PlayerId }
  | { type: "march"; player: PlayerId; from: number; to: number; units: Units }
  | { type: "reveal"; player: PlayerId; sector: number }
  | { type: "capture"; player: PlayerId; sector: number; previous: PlayerId | null }
  | {
      type: "battle";
      sector: number;
      attack: BattleSide;
      defense: BattleSide;
      attackerWins: boolean;
      retreat: number | null;
      /** Almas que saquea quien ataca, si vence. */
      spoils: number;
      /** Cartas que roba quien vence, por sus Coliseos. */
      cards: number;
    }
  | { type: "recruit"; player: PlayerId; sector: number; units: Units }
  | { type: "build"; player: PlayerId; sector: number; building: BuildingId; level: number }
  | { type: "train"; player: PlayerId; unit: UnitType }
  | { type: "research"; player: PlayerId; branch: TechBranch; level: number }
  | { type: "claim"; player: PlayerId; mission: MissionId; secret: boolean; dominion: number }
  | { type: "swap"; player: PlayerId }
  /** Una misión pública que nadie ha cumplido deja sitio a otra. */
  | { type: "expire"; mission: MissionId }
  | { type: "wheel"; player: PlayerId; ring: SpinRing; spin: Spin }
  | { type: "eruption"; player: PlayerId; sector: number }
  | { type: "defile"; player: PlayerId; sector: number }
  | { type: "awaken"; player: PlayerId; sector: number; previous: PlayerId | null }
  | { type: "card"; player: PlayerId; card: CardId }
  | { type: "buy"; player: PlayerId }
  | { type: "effect"; player: PlayerId; effect: Effect }
  /** Quien jugó Edicto retira una misión pública. */
  | { type: "edict"; player: PlayerId; mission: MissionId }
  /** La rueda no mueve el anillo que anunciaba, porque está anclado. */
  | { type: "held"; ring: SpinRing }
  | {
      type: "rotate";
      ring: SpinRing;
      steps: number;
      player: PlayerId | null;
      cause: "wheel" | "card" | "passive";
    }
  | { type: "quake"; player: PlayerId; sector: number; building: BuildingId; level: number }
  | { type: "fault" | "exchange"; player: PlayerId; sectors: [number, number] }
  | { type: "over"; winner: PlayerId }
);

/** Un evento sin numerar. El reparto por miembro conserva la unión discriminada. */
export type NewEvent = GameEvent extends infer E
  ? E extends GameEvent
    ? Omit<E, "id">
    : never
  : never;

/** Lo que comparten el estado completo y la vista de un jugador. */
export interface PublicState {
  version: number;
  round: number;
  active: PlayerId;
  actionsLeft: number;
  passiveUsed: boolean;
  /** Si ya ha marchado algún ejército este turno. */
  marched: boolean;
  feats: Feats;
  /** Misiones cumplidas este turno. */
  claims: number;
  /** Misiones a la vista de todos, de la más antigua a la más nueva. */
  missions: MissionId[];
  /** Si alguien ha cumplido una misión pública en esta ronda. */
  publicClaimed: boolean;
  players: Player[];
  sectors: Sector[];
  /** Pasos de 45° acumulados de cada anillo; el del trono es siempre 0. */
  rotation: [number, number, number, number];
  wheel: WheelFace;
  effects: Effect[];
  discard: CardId[];
  events: GameEvent[];
  winner: PlayerId | null;
}

/** Un número basta para jugar en local. Con cuatro no se puede adivinar probando. */
export type Seed = number | [number, number, number, number];

export interface GameState extends PublicState {
  rng: Seed;
  deck: CardId[];
  wheelBag: WheelFace[];
  missionDeck: MissionId[];
  missionDiscard: MissionId[];
  nextEvent: number;
}

export interface GameView extends PublicState {
  viewer: PlayerId;
  deckSize: number;
}

export interface CardTarget {
  ring?: SpinRing;
  /** Pasos con signo: positivo en el sentido del reloj. */
  steps?: number;
  sector?: number;
  sector2?: number;
  mission?: MissionId;
}

export type Action =
  | { type: "march"; from: number; to: number; units: Units }
  | { type: "recruit"; sector: number; units: Units }
  | { type: "build"; sector: number; building: BuildingId }
  /** Mejora a nivel II un tipo de tropa. */
  | { type: "train"; unit: UnitType }
  /** Mejora a nivel II un edificio. */
  | { type: "improve"; sector: number }
  /** Sube un nivel en una rama de tecnología. */
  | { type: "research"; branch: TechBranch }
  | { type: "claim"; mission: MissionId }
  /** Cambia una misión secreta por otra. */
  | { type: "swap"; mission: MissionId }
  | { type: "card"; card: CardId; target: CardTarget }
  /** Compra la primera carta del mazo sin saber cuál es. */
  | { type: "buy" }
  | { type: "twist"; ring: SpinRing; spin: Spin }
  | { type: "endTurn" };

export type Result = { ok: true; state: GameState } | { ok: false; reason: string };
