import type { GameState, GameView, PlayerId } from "./types.ts";

/** Lo que ve un jugador: sin manos rivales, mazo, semilla ni contenido de sectores ocultos. */
export function viewFor(state: GameState, viewer: PlayerId): GameView {
  const { rng: _rng, deck, wheelBag: _bag, nextEvent: _next, ...visible } = state;
  return {
    ...structuredClone(visible),
    viewer,
    deckSize: deck.length,
    players: state.players.map((player) => ({
      ...player,
      upgrades: [...player.upgrades],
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
