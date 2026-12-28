export type PlayerId = 0 | 1 | 2 | 3;
/** 0 es el trono; 1, 2 y 3 son los anillos interior, medio y exterior. */
export type Ring = 0 | 1 | 2 | 3;
export type SpinRing = 1 | 2 | 3;
/** 1 gira en el sentido del reloj; -1, al contrario. */
export type Spin = 1 | -1;

export type FactionId = "baal" | "mammon" | "belcebu" | "leviatan";
export type UnitType = "imp" | "hound" | "colossus";
export type Units = Record<UnitType, number>;
export type BuildingId =
  "mine" | "bastion" | "portal" | "altar" | "arena" | "forge" | "pandemonium";
export type Terrain = "throne" | "citadel" | "souls" | "brimstone" | "ruins" | "bones" | "crater";
export type Resource = "souls" | "brimstone";

export type BattleCardId =
  | "fury"
  | "smash"
  | "loaded"
  | "fodder"
  | "curse"
  | "ambush"
  | "stampede"
  | "swarm"
  | "carnage"
  | "spoils"
  | "silence";
export type TurnCardId =
  "frenzy" | "tithe" | "alchemy" | "eye" | "thief" | "bribe" | "horde" | "plague";
export type CataclysmId =
  | "gear"
  | "vortex"
  | "quake"
  | "fault"
  | "rift"
  | "clock"
  | "maelstrom"
  | "eruption"
  | "defile"
  | "awaken";
export type CardId = BattleCardId | TurnCardId | CataclysmId;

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
}

export interface WheelFace {
  ring: SpinRing;
  spin: Spin;
}

export interface Battle {
  attacker: PlayerId;
  defender: PlayerId | null;
  from: number;
  to: number;
  units: Units;
  /** Quién tiene que decidir su carta. */
  step: "attacker" | "defender";
  attackCard: BattleCardId | null;
}

export interface BattleSide {
  player: PlayerId | null;
  units: Units;
  base: number;
  dice: number[];
  die: number;
  card: BattleCardId | null;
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
      /** Dominio que gana quien ataca. */
      dominion: number;
    }
  | { type: "recruit"; player: PlayerId; sector: number; units: Units }
  | { type: "build"; player: PlayerId; sector: number; building: BuildingId; level: number }
  | { type: "train"; player: PlayerId; unit: UnitType }
  | { type: "steal"; player: PlayerId; from: PlayerId }
  | { type: "bribe"; player: PlayerId; sector: number }
  | { type: "plague"; player: PlayerId; sector: number; victim: PlayerId; units: Units }
  | { type: "wheel"; player: PlayerId; ring: SpinRing; spin: Spin }
  | { type: "eruption"; player: PlayerId; sector: number }
  | { type: "defile"; player: PlayerId; sector: number }
  | { type: "awaken"; player: PlayerId; sector: number; previous: PlayerId | null }
  | { type: "card"; player: PlayerId; card: CardId }
  | { type: "burn"; player: PlayerId; card: CardId; gain: Resource }
  | { type: "offering"; player: PlayerId; cards: number }
  | {
      type: "rotate";
      ring: SpinRing;
      steps: number;
      player: PlayerId | null;
      cause: "wheel" | "card" | "passive";
    }
  | { type: "quake"; player: PlayerId; sector: number; building: BuildingId; level: number }
  | { type: "fault"; player: PlayerId; sectors: [number, number] }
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
  /** Si el Coliseo ya ha dado Dominio este turno. */
  arenaUsed: boolean;
  players: Player[];
  sectors: Sector[];
  /** Pasos de 45° acumulados de cada anillo; el del trono es siempre 0. */
  rotation: [number, number, number, number];
  wheel: WheelFace;
  discard: CardId[];
  battle: Battle | null;
  events: GameEvent[];
  winner: PlayerId | null;
}

export interface GameState extends PublicState {
  rng: number;
  deck: CardId[];
  wheelBag: WheelFace[];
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
}

export type Action =
  | { type: "march"; from: number; to: number; units: Units }
  | { type: "recruit"; sector: number; units: Units }
  | { type: "build"; sector: number; building: BuildingId }
  /** Mejora a nivel II un tipo de tropa. */
  | { type: "train"; unit: UnitType }
  /** Mejora a nivel II un edificio. */
  | { type: "improve"; sector: number }
  | { type: "card"; card: CardId; target?: CardTarget }
  | { type: "offering" }
  | { type: "burn"; card: CardId; gain: Resource }
  | { type: "twist"; ring: SpinRing; spin: Spin }
  | { type: "battleCard"; card: BattleCardId | null }
  | { type: "endTurn" };

export type Result = { ok: true; state: GameState } | { ok: false; reason: string };
