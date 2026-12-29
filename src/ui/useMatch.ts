import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { chooseAction } from "../ai/ai.ts";
import type { Skill } from "../ai/skill.ts";
import {
  type Action,
  applyAction,
  decider,
  type GameEvent,
  type GameState,
  type GameView,
  type PlayerId,
  sideOf,
  viewFor,
} from "../engine/index.ts";
import type { SeatView } from "../online/protocol.ts";
import type { LessonId } from "./guide.ts";
import { cuesOf, play } from "./sound.ts";
import { type Match, saveMatch } from "./storage.ts";
import { advance, rewind } from "./turn.ts";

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
  /** Quien mira está en la batalla en curso. */
  fighting: boolean;
  /** Dos personas en el mismo dispositivo: cada una ordena de una vez todas sus tácticas. */
  whole: boolean;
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
    // El resultado de una batalla propia suena al enseñarlo: antes diría cómo acaba.
    const cues = cuesOf(fresh, people, holder);
    play(cues.filter((cue) => cue !== "battleWon" && cue !== "battleLost"));
    const shown = fresh.findLast(
      (event): event is BattleEvent =>
        event.type === "battle" &&
        [event.attack.player, event.defense.player].some((id) => id !== null && people[id]),
    );
    if (shown) setBattle(shown);
  }, [events, people, holder]);
  return [battle, useCallback(() => setBattle(null), [])];
}

/** Si los dos bandos de la batalla en curso los llevan personas. */
export function isShared({ battle, active, sectors }: GameState, humans: boolean[]): boolean {
  const defender = battle && sectors[battle.to].owner;
  return typeof defender === "number" && humans[active] && humans[defender];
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
      return advance(current, action, result.state);
    });
  }, []);

  useEffect(() => saveMatch(over ? null : match), [match, over]);

  // La partida espera a la persona atacada, y el motor no lo anota.
  const attacked = state.battle?.rounds.length === 0 && humans[turnOf] && turnOf !== state.active;
  useEffect(() => {
    if (attacked) play(["attacked"]);
  }, [attacked]);

  useEffect(() => {
    if (over || battle || humans[turnOf]) return;
    const timer = setTimeout(
      () => dispatch(chooseAction(viewFor(state, turnOf), skill)),
      // Hasta que acaba la ronda de una batalla no hay nada que seguir.
      state.battle ? AI_DELAY.fast : AI_DELAY[pace],
    );
    return () => clearTimeout(timer);
  }, [state, humans, skill, turnOf, over, battle, pace, dispatch]);

  const myTurn = !over && turnOf === viewer && humans[viewer] && handoff === null;
  const goBack = () => {
    setError(null);
    setMatch(rewind);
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
    fighting: humans[viewer] && handoff === null && !battle && sideOf(state, viewer) !== null,
    whole: isShared(state, humans),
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
