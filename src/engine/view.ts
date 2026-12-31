import type { Battle, GameState, GameView, PlayerId, Side } from "./types.ts";

/** El bando de un jugador en la batalla en curso, o `null` si no pelea en ella. */
export function sideOf(
  { battle, active, sectors }: Pick<GameState, "battle" | "active" | "sectors">,
  player: PlayerId,
): Side | null {
  if (!battle) return null;
  if (player === active) return "attack";
  return sectors[battle.to].owner === player ? "defense" : null;
}

/** La batalla sin lo que los demás guardan en secreto. */
function hideTactics(battle: Battle, mine: Side | null): Battle {
  const hide = (cards: Battle["hands"]) => ({
    attack: mine === "attack" ? [...cards.attack] : cards.attack.map(() => null),
    defense: mine === "defense" ? [...cards.defense] : cards.defense.map(() => null),
  });
  return {
    ...structuredClone(battle),
    hands: hide(battle.hands),
    orders: hide(battle.orders),
  };
}

/** Lo que ve un jugador: sin manos, tácticas ni misiones rivales, mazos, semilla ni contenido de sectores ocultos. */
export function viewFor(state: GameState, viewer: PlayerId): GameView {
  const {
    rng: _rng,
    deck,
    wheelBag: _bag,
    missionDeck: _missions,
    missionDiscard: _used,
    powerDeck: _powers,
    nextEvent: _next,
    ...visible
  } = state;
  return {
    ...structuredClone(visible),
    battle: state.battle && hideTactics(state.battle, sideOf(state, viewer)),
    viewer,
    deckSize: deck.length,
    players: state.players.map((player) => ({
      ...player,
      powers: [...player.powers],
      missions: player.id === viewer ? [...player.missions] : player.missions.map(() => null),
      hand: player.id === viewer ? [...player.hand] : player.hand.map(() => null),
    })),
    sectors: state.sectors.map((sector) => ({
      ...sector,
      units: { ...sector.units },
      ...(sector.revealed ? {} : { terrain: null, yield: 0, guardian: 0 }),
    })),
  };
}
