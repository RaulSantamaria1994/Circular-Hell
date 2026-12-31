import {
  type Action,
  applyAction,
  createGame,
  type GameConfig,
  type GameEvent,
  type GameState,
  legalActions,
  noUnits,
  type PlayerId,
  pickerOf,
  type Sector,
  type SinId,
  type Units,
} from "../src/engine/index.ts";

export const army = (units: Partial<Units>): Units => ({ ...noUnits(), ...units });

/** Los cuatro eligen pecado: Baal, si juega primero, se queda con Soberbia. */
export function choose(state: GameState): GameState {
  const free: SinId[] = ["sloth", "gluttony", "envy", "pride", "lust", "greed", "wrath"];
  let next = state;
  while (pickerOf(next) !== null) {
    const sin = free.find((id) => next.sins[id].by === null) as SinId;
    next = act(next, { type: "pick", sin });
  }
  return next;
}

/** Pasa la elección de pecado, sin que nadie saque nada de ella en el turno que empieza. */
export const settle = (state: GameState): GameState =>
  pickerOf(state) === null ? state : { ...choose(state), boons: [] };

/** Una partida en el primer turno. */
export const startGame = (config: GameConfig): GameState => settle(createGame(config));

/** Acaba el turno y, si empieza otra ronda, pasa la elección de pecado. */
export const endTurn = (state: GameState): GameState => settle(act(state, { type: "endTurn" }));

/** Acaba varios turnos seguidos. */
export const pass = (state: GameState, turns = 1): GameState =>
  turns === 0 ? state : pass(endTurn(state), turns - 1);

/** Partida con todos los sectores a la vista, sin guardianes y sin cartas en mano. */
export function openGame(seed = 7): GameState {
  const state = startGame({ seed });
  for (const sector of state.sectors) {
    sector.revealed = true;
    sector.guardian = 0;
  }
  for (const player of state.players) {
    player.hand = [];
    player.souls = 20;
    player.brimstone = 20;
  }
  return state;
}

export function act(state: GameState, action: Action): GameState {
  const result = applyAction(state, action);
  if (!result.ok) throw new Error(result.reason);
  return result.state;
}

export const reasonFor = (state: GameState, action: Action) => {
  const result = applyAction(state, action);
  return result.ok ? null : result.reason;
};

export const sectorAt = (state: GameState, ring: number, index: number): Sector =>
  state.sectors.find((s) => s.ring === ring && s.index === index) as Sector;

export const place = (sector: Sector, owner: PlayerId, units: Partial<Units>) =>
  Object.assign(sector, { owner, units: army(units) });

export function lastEvent<T extends GameEvent["type"]>(state: GameState, type: T) {
  return state.events.findLast((e) => e.type === type) as Extract<GameEvent, { type: T }>;
}

/** Acaba la batalla en curso: cada bando juega sus tácticas en el orden en que las tiene. */
export function finish(state: GameState): GameState {
  let next = state;
  while (next.battle) next = act(next, legalActions(next)[0]);
  return next;
}

/** Avanza la semilla hasta que la batalla que abre la acción acabe como se pide. */
export function withDice(
  state: GameState,
  action: Action,
  accept: (battle: Extract<GameEvent, { type: "battle" }>) => boolean,
): GameState {
  for (let rng = 1; rng < 5000; rng++) {
    const next = finish(act({ ...state, rng }, action));
    const battle = lastEvent(next, "battle");
    if (battle && accept(battle)) return next;
  }
  throw new Error("Ninguna tirada cumple la condición.");
}
