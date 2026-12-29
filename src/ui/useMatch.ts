import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { chooseAction } from "../ai/ai.ts";
import type { Skill } from "../ai/skill.ts";
import {
  type Action,
  applyAction,
  decider,
  type GameEvent,
  type GameView,
  legalActions,
  type PlayerId,
  remember,
  undo,
  viewFor,
} from "../engine/index.ts";
import type { SeatView } from "../online/protocol.ts";
import { type LessonId, learn } from "./guide.ts";
import { cuesOf, play } from "./sound.ts";
import { type Match, saveMatch } from "./storage.ts";

type BattleEvent = Extract<GameEvent, { type: "battle" }>;
export const AI_DELAY = { normal: 750, fast: 160 } as const;
export type Pace = keyof typeof AI_DELAY;

/** Lo que la pantalla sabe de una partida y puede pedirle, se juegue donde se juegue. */
export interface MatchControls {
  view: GameView;
  /** Qué demonios llevan personas. */
  humans: boolean[];
  skill: Skill;
  turnOf: PlayerId;
  over: boolean;
  /** A quién hay que pasarle el dispositivo. */
  handoff: PlayerId | null;
  battle: BattleEvent | null;
  error: string | null;
  myTurn: boolean;
  takeDevice: () => void;
  closeBattle: () => void;
  dispatch: (action: Action) => void;
  /** Deshace la última acción, o `null` si no se puede. */
  undo: (() => void) | null;
  guide: LessonId[] | undefined;
  /** Da por leída una lección. */
  read: (id: LessonId) => void;
  stopGuide: () => void;
  /** Solo en una partida a distancia. */
  online?: {
    seats: SeatView[];
    until: number | null;
    /** La IA juega por ti. */
    away: boolean;
    /** Has pedido volver sin tiempo: te toca en el turno siguiente. */
    returning: boolean;
    lost: boolean;
    back: () => void;
  };
}

/**
 * Hace sonar los sucesos nuevos y guarda la última batalla de estas personas hasta que se cierra.
 * Lo que ya había al llegar no es nuevo, salvo que la partida acabe de empezar.
 */
export function useNews(
  events: GameEvent[],
  people: boolean[],
  holder: PlayerId | null,
  fromStart = false,
): [BattleEvent | null, () => void] {
  const [battle, setBattle] = useState<BattleEvent | null>(null);
  const seen = useRef(fromStart ? 0 : (events.at(-1)?.id ?? 0));
  useEffect(() => {
    const fresh = events.filter((event) => event.id > seen.current);
    seen.current = events.at(-1)?.id ?? 0;
    play(cuesOf(fresh, people, holder));
    const shown = fresh.findLast(
      (event): event is BattleEvent =>
        event.type === "battle" &&
        [event.attack.player, event.defense.player].some((id) => id !== null && people[id]),
    );
    if (shown) setBattle(shown);
  }, [events, people, holder]);
  return [battle, useCallback(() => setBattle(null), [])];
}

/** Lleva una partida local: aplica acciones, mueve la IA y decide quién mira la pantalla. */
export function useMatch(initial: Match, pace: Pace): MatchControls {
  const [match, setMatch] = useState(initial);
  const { state, humans, skill } = match;
  const severalHumans = humans.filter(Boolean).length > 1;
  const onlyHuman = Math.max(0, humans.indexOf(true)) as PlayerId;
  /** Quién tiene el dispositivo; `null` obliga a pasar por la pantalla de relevo. */
  const [holder, setHolder] = useState<PlayerId | null>(severalHumans ? null : onlyHuman);
  const [battle, closeBattle] = useNews(state.events, humans, holder);
  const [error, setError] = useState<string | null>(null);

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
      const { state: before, humans: people, past = [], guide } = current;
      return {
        ...current,
        state: result.state,
        past: people[decider(before)] ? remember(past, before, result.state) : [],
        guide: guide && people[decider(before)] ? learn(guide, before, action) : guide,
      };
    });
  }, []);

  useEffect(() => saveMatch(over ? null : match), [match, over]);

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

  const myTurn = !over && turnOf === viewer && humans[viewer] && handoff === null;
  const goBack = () => {
    setError(null);
    setMatch((current) => {
      const to = current.past?.at(-1);
      if (!to) return current;
      return { ...current, state: undo(current.state, to), past: current.past?.slice(0, -1) };
    });
  };

  return {
    view,
    humans,
    skill,
    turnOf,
    over,
    handoff,
    battle,
    error,
    myTurn,
    takeDevice: () => setHolder(turnOf),
    closeBattle,
    dispatch,
    undo: myTurn && match.past?.length ? goBack : null,
    guide: match.guide,
    read: (id) =>
      setMatch((current) => ({ ...current, guide: current.guide && [...current.guide, id] })),
    stopGuide: () => setMatch((current) => ({ ...current, guide: undefined })),
  };
}
