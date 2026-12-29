import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { chooseAction } from "../ai/ai.ts";
import {
  type Action,
  applyAction,
  decider,
  type GameEvent,
  legalActions,
  type PlayerId,
  viewFor,
} from "../engine/index.ts";
import { type LessonId, learn } from "./guide.ts";
import { cuesOf, play } from "./sound.ts";
import { type Match, saveMatch } from "./storage.ts";

type BattleEvent = Extract<GameEvent, { type: "battle" }>;
export const AI_DELAY = { normal: 750, fast: 160 } as const;
export type Pace = keyof typeof AI_DELAY;

/** Lleva la partida: aplica acciones, mueve la IA y decide quién mira la pantalla. */
export function useMatch(initial: Match, pace: Pace) {
  const [match, setMatch] = useState(initial);
  const { state, humans, skill } = match;
  const severalHumans = humans.filter(Boolean).length > 1;
  const onlyHuman = Math.max(0, humans.indexOf(true)) as PlayerId;
  /** Quién tiene el dispositivo; `null` obliga a pasar por la pantalla de relevo. */
  const [holder, setHolder] = useState<PlayerId | null>(severalHumans ? null : onlyHuman);
  const [battle, setBattle] = useState<BattleEvent | null>(null);
  const [error, setError] = useState<string | null>(null);
  const seenEvent = useRef(initial.state.nextEvent - 1);

  const turnOf = decider(state);
  const over = state.winner !== null;
  const handoff = !over && !battle && humans[turnOf] && holder !== turnOf ? turnOf : null;
  const viewer = holder ?? turnOf;
  const view = useMemo(() => viewFor(state, viewer), [state, viewer]);

  const dispatch = useCallback((action: Action) => {
    setMatch((current) => {
      const result = applyAction(current.state, action);
      if (!result.ok) {
        setError(result.reason);
        return current;
      }
      setError(null);
      const { state: before, humans: people, guide } = current;
      return {
        ...current,
        state: result.state,
        guide: guide && people[decider(before)] ? learn(guide, before, action) : guide,
      };
    });
  }, []);

  useEffect(() => saveMatch(over ? null : match), [match, over]);

  useEffect(() => {
    const fresh = state.events.filter((event) => event.id > seenEvent.current);
    seenEvent.current = state.nextEvent - 1;
    play(cuesOf(fresh, humans, holder));
    const shown = fresh.findLast(
      (event): event is BattleEvent =>
        event.type === "battle" &&
        [event.attack.player, event.defense.player].some((id) => id !== null && humans[id]),
    );
    if (shown) setBattle(shown);
  }, [state, humans, holder]);

  // La partida se para hasta que la persona atacada elige carta, y el motor no lo anota.
  const attacked =
    state.battle?.step === "defender" && humans[turnOf] && legalActions(state).length > 1;
  useEffect(() => {
    if (attacked) play(["attacked"]);
  }, [attacked]);

  useEffect(() => {
    if (over || battle) return;
    if (!humans[turnOf]) {
      const timer = setTimeout(
        () => dispatch(chooseAction(viewFor(state, turnOf), skill)),
        AI_DELAY[pace],
      );
      return () => clearTimeout(timer);
    }
    // Sin carta de combate jugable no hay nada que decidir.
    if (state.battle && legalActions(state).length === 1)
      dispatch({ type: "battleCard", card: null });
  }, [state, humans, skill, turnOf, over, battle, pace, dispatch]);

  return {
    view,
    humans,
    skill,
    turnOf,
    over,
    handoff,
    battle,
    error,
    myTurn: !over && turnOf === viewer && humans[viewer] && handoff === null,
    takeDevice: () => setHolder(turnOf),
    closeBattle: () => setBattle(null),
    dispatch,
    guide: match.guide,
    /** Da por leída una lección. */
    read: (id: LessonId) =>
      setMatch((current) => ({ ...current, guide: current.guide && [...current.guide, id] })),
    stopGuide: () => setMatch((current) => ({ ...current, guide: undefined })),
  };
}

export type MatchControls = ReturnType<typeof useMatch>;
