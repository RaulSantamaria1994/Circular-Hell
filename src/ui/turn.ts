// Lo que cambia en una partida local con cada acción y al deshacerla.
import { type Action, decider, type GameState, remember, undo } from "../engine/index.ts";
import { learn } from "./guide.ts";
import type { Match } from "./storage.ts";

/** La partida después de una acción que el motor ha aceptado y que la deja en `state`. */
export function advance(match: Match, action: Action, state: GameState): Match {
  const { state: before, humans, past = [], taught = [], guide } = match;
  if (!humans[decider(before)]) return { ...match, state, past: [], taught: [] };
  const learned = guide && learn(guide, before, action);
  const next = remember(past, before, state);
  return {
    ...match,
    state,
    past: next,
    taught: next.length > 0 ? [...taught, learned?.slice(guide?.length) ?? []] : [],
    guide: learned,
  };
}

/** Deshace la última acción, y con ella las lecciones que dio por aprendidas. */
export function rewind(match: Match): Match {
  const { state, past = [], taught = [], guide } = match;
  const to = past.at(-1);
  if (!to) return match;
  const lost = taught.at(-1) ?? [];
  return {
    ...match,
    state: undo(state, to),
    past: past.slice(0, -1),
    taught: taught.slice(0, -1),
    guide: guide?.filter((id) => !lost.includes(id)),
  };
}
