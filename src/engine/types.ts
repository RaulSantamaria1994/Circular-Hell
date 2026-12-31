export type PlayerId = 0 | 1 | 2 | 3;
/** 0 es el trono; 1, 2 y 3 son los anillos interior, medio y exterior. */
export type Ring = 0 | 1 | 2 | 3;
export type SpinRing = 1 | 2 | 3;
/** 1 gira en el sentido del reloj; -1, al contrario. */
export type Spin = 1 | -1;

export type FactionId = "baal" | "mammon" | "belcebu" | "leviatan";
export type UnitType = "imp" | "colossus" | "hound";
export type Units = Record<UnitType, number>;
export type BuildingId =
  "mine" | "bastion" | "portal" | "altar" | "arena" | "forge" | "pandemonium";
export type Terrain = "throne" | "citadel" | "souls" | "brimstone" | "ruins" | "bones" | "crater";
export type Resource = "souls" | "brimstone";

/** Los poderes. Hay una sola copia de cada uno. */
export type PowerId =
  | "imps"
  | "colossi"
  | "hounds"
  | "haste"
  | "levy"
  | "works"
  | "spells"
  | "tithe"
  | "vein"
  | "oracle"
  | "whispers"
  | "fury"
  | "hide"
  | "reaper"
  | "wings"
  | "gates";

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
  | "pack"
  | "pact"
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

/** Los siete pecados: soberbia, avaricia, lujuria, envidia, gula, ira y pereza. */
export type SinId = "pride" | "greed" | "lust" | "envy" | "gluttony" | "wrath" | "sloth";
/** Un pecado en esta ronda. */
export interface Sin {
  /** Quién lo ha elegido. */
  by: PlayerId | null;
  /** Almas que se queda quien lo elija. */
  souls: number;
}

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
  /** Los poderes que ha comprado, en orden. */
  powers: PowerId[];
  /** Ataques de otros demonios rechazados desde el final de su turno anterior. */
  stands: number;
  /** Misiones secretas. En la vista de otro jugador, cada una es `null`. */
  missions: (MissionId | null)[];
}

export interface WheelFace {
  ring: SpinRing;
  spin: Spin;
}

/** Almas que alguien ha puesto en un giro para que la rueda haga ese. */
export interface Bid extends WheelFace {
  player: PlayerId;
  souls: number;
}

export type Side = "attack" | "defense";

/** Clase de una táctica: cada una vence a otra. */
export type Stance = "offense" | "defense" | "maneuver";
/** Una táctica por carta: cinco de cada mazo. */
export type TacticId =
  | "barrage"
  | "volley"
  | "screen"
  | "distance"
  | "lure"
  | "clash"
  | "hammer"
  | "line"
  | "ranks"
  | "column"
  | "charge"
  | "strike"
  | "escort"
  | "speed"
  | "dodge";
/** Lo que hace una táctica según las tropas que la juegan. Varias tácticas comparten alguna. */
export type VersionId =
  | "advance"
  | "salvo"
  | "curtain"
  | "cover"
  | "together"
  | "guerrilla"
  | "harass"
  | "feint"
  | "unstoppable"
  | "armored"
  | "anvil"
  | "pikes"
  | "shields"
  | "bait"
  | "detour"
  | "stampede"
  | "spearhead"
  | "first"
  | "withdraw"
  | "fallback"
  | "pincer"
  | "flank";

/** Cara de un dado: `both` es apoyo y defensa a la vez; `either`, una de las dos. */
export type Face = "miss" | "attack" | "guard" | "support" | "both" | "either";
export interface Die {
  unit: UnitType;
  face: Face;
  /** El rival lo ha anulado, robado o matado antes de tiempo. */
  lost?: true;
}

export interface RoundSide {
  tactic: TacticId;
  /** La versión que permitían sus tropas, o `null` si ha improvisado. */
  version: VersionId | null;
  /** La táctica del rival vence a la suya. */
  beaten: boolean;
  dice: Die[];
  /** Totales después de aplicar tácticas y edificios. */
  attack: number;
  guard: number;
  support: number;
  losses: Units;
}
export interface BattleRound extends Record<Side, RoundSide> {
  /** Quién tiene la superioridad táctica. */
  superior: Side | null;
}

/** Una batalla que espera a que alguien elija táctica. */
export interface Battle {
  from: number;
  to: number;
  /** Las tropas vivas de quien ataca. Las de quien defiende siguen en el sector. */
  units: Units;
  /** Dados de un guardián o de un Bastión sin tropas; 0 si defiende un ejército. */
  guards: number;
  /** Tácticas sin jugar. En la vista de otro jugador, cada una es `null`. */
  hands: Record<Side, (TacticId | null)[]>;
  /** Tácticas elegidas para las próximas rondas. También se ocultan al rival. */
  orders: Record<Side, (TacticId | null)[]>;
  rounds: BattleRound[];
}

export interface BattleSide {
  player: PlayerId | null;
  /** Las tropas al empezar, o los dados del guardián. */
  units: Units;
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
  /** Alguien elige pecado y se queda las almas que tenía encima. */
  | { type: "pick"; player: PlayerId; sin: SinId; souls: number }
  /** Un pecado hace efecto. `from` es el rival al que se le ha pagado por él. */
  | { type: "sin"; player: PlayerId; sin: SinId; from: PlayerId | null }
  | { type: "march"; player: PlayerId; from: number; to: number; units: Units }
  | { type: "reveal"; player: PlayerId; sector: number }
  | { type: "capture"; player: PlayerId; sector: number; previous: PlayerId | null }
  | {
      type: "battle";
      sector: number;
      attack: BattleSide;
      defense: BattleSide;
      attackerWins: boolean;
      /** Dados de un guardián o de un Bastión sin tropas; 0 si defendía un ejército. */
      guards: number;
      /** Solo en la última batalla: en las anteriores está vacío. */
      rounds: BattleRound[];
      /** Almas que saquea quien ataca, si vence. */
      spoils: number;
      /** Cartas que roba quien vence, por sus Coliseos. */
      cards: number;
    }
  | { type: "recruit"; player: PlayerId; sector: number; units: Units }
  | { type: "build"; player: PlayerId; sector: number; building: BuildingId; level: number }
  | { type: "power"; player: PlayerId; power: PowerId }
  | { type: "claim"; player: PlayerId; mission: MissionId; secret: boolean; dominion: number }
  | { type: "swap"; player: PlayerId }
  /** Una misión pública que nadie ha cumplido deja sitio a otra. */
  | { type: "expire"; mission: MissionId }
  | { type: "wheel"; player: PlayerId; ring: SpinRing; spin: Spin }
  | ({ type: "bid" } & Bid)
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

/** De dónde ha sacado su Dominio un jugador. */
export interface Origins {
  public: number;
  secret: number;
  throne: number;
}

/** Lo que se cuenta al acabar. Es público: sale de sucesos que han visto todos. */
export interface Story {
  /** Uno por jugador. */
  origins: Origins[];
  /** La batalla entre dos demonios con más muertos, sin sus rondas. */
  battle: { round: number; event: Extract<GameEvent, { type: "battle" }> } | null;
}

/** Lo que comparten el estado completo y la vista de un jugador. */
export interface PublicState {
  version: number;
  round: number;
  active: PlayerId;
  actionsLeft: number;
  passiveUsed: boolean;
  /** Lo que ya se ha hecho en este turno, de lo que un poder deja gratis solo la primera vez. */
  done: Action["type"][];
  sins: Record<SinId, Sin>;
  /** Pecados que hacen efecto este turno. Los que ahorran una acción se quitan al usarlos. */
  boons: SinId[];
  /** Si ya ha usado este turno el pecado de un rival. */
  borrowed: boolean;
  feats: Feats;
  battle: Battle | null;
  /** Misiones cumplidas este turno. */
  claims: number;
  /** Misiones a la vista de todos, de la más antigua a la más nueva. */
  missions: MissionId[];
  /** Los poderes que se pueden comprar. */
  table: PowerId[];
  /** Si alguien ha cumplido una misión pública en esta ronda. */
  publicClaimed: boolean;
  players: Player[];
  sectors: Sector[];
  /** Pasos de 45° acumulados de cada anillo; el del trono es siempre 0. */
  rotation: [number, number, number, number];
  /** El giro que anuncia la rueda. */
  wheel: WheelFace;
  /** Las pujas de esta ronda, en orden. */
  bids: Bid[];
  effects: Effect[];
  discard: CardId[];
  events: GameEvent[];
  /** Falta en las partidas empezadas antes de que se contara. */
  story?: Story;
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
  /** Los poderes que todavía no han salido. */
  powerDeck: PowerId[];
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
  /** Elige pecado al empezar la ronda. */
  | { type: "pick"; sin: SinId }
  /** Usa el pecado de un rival y se lo paga. */
  | { type: "borrow"; sin: SinId }
  | { type: "march"; from: number; to: number; units: Units }
  | { type: "recruit"; sector: number; units: Units }
  | { type: "build"; sector: number; building: BuildingId }
  /** Mejora a nivel II un edificio. */
  | { type: "improve"; sector: number }
  | { type: "power"; power: PowerId }
  | { type: "claim"; mission: MissionId }
  /** Cambia una misión secreta por otra. */
  | { type: "swap"; mission: MissionId }
  | { type: "card"; card: CardId; target: CardTarget }
  /** Compra la primera carta del mazo sin saber cuál es. */
  | { type: "buy" }
  | { type: "twist"; ring: SpinRing; spin: Spin }
  /** Pone almas en un giro de la rueda. */
  | { type: "bid"; ring: SpinRing; spin: Spin; souls: number }
  /** Elige táctica para la próxima ronda de la batalla, o para varias en orden. */
  | { type: "tactic"; tactics: TacticId[] }
  | { type: "endTurn" };

export type Result = { ok: true; state: GameState } | { ok: false; reason: string };
