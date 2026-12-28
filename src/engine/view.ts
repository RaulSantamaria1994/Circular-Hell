import type { GameState, GameView, PlayerId } from "./types.ts";

/** Lo que ve un jugador: sin manos ni misiones rivales, mazos, semilla ni contenido de sectores ocultos. */
export function viewFor(state: GameState, viewer: PlayerId): GameView {
  const {
    rng: _rng,
    deck,
    wheelBag: _bag,
    missionDeck: _missions,
    missionDiscard: _used,
    nextEvent: _next,
    ...visible
  } = state;
  return {
    ...structuredClone(visible),
    viewer,
    deckSize: deck.length,
    players: state.players.map((player) => ({
      ...player,
      elite: [...player.elite],
      tech: { ...player.tech },
      missions: player.id === viewer ? [...player.missions] : player.missions.map(() => null),
      hand: player.id === viewer ? [...player.hand] : player.hand.map(() => null),
    })),
    sectors: state.sectors.map((sector) => ({
      ...sector,
      units: { ...sector.units },
      ...(sector.revealed ? {} : { terrain: null, yield: 0, guardian: 0 }),
    })),
    battle: state.battle && {
      ...state.battle,
      units: { ...state.battle.units },
      attackCard: state.battle.attacker === viewer ? state.battle.attackCard : null,
    },
  };
}
