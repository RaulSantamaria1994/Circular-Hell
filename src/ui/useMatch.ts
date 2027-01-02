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
  isArriving,
  type PlayerId,
  pickerOf,
  sideOf,
  viewFor,
} from "../engine/index.ts";
import type { SeatView } from "../online/protocol.ts";
import type { LessonId } from "./guide.ts";
import { FLIGHT } from "./motion.ts";
import { type BattleEvent, newsCues, play } from "./sound.ts";
import { type Match, saveMatch } from "./storage.ts";
import { advance, rewind } from "./turn.ts";

export const AI_DELAY = { normal: 750, fast: 160 } as const;
export type Pace = keyof typeof AI_DELAY;
/** La primera táctica espera a que lleguen las tropas, con un margen para que nada coincida. */
const AI_ARRIVAL = FLIGHT + 50;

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
  /** Varias personas eligen pecado ante la misma pantalla: no se enseña nada secreto. */
  gathered: boolean;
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
    /** Alguien ha pedido ya la revancha. */
    awaited: boolean;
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
  const last = events.at(-1)?.id ?? 0;
  const [battle, setBattle] = useState<BattleEvent | null>(null);
  const [read, setRead] = useState(fromStart ? 0 : last);
  // Al dibujar y no después: el tablero tiene que saber ya que la batalla lo tapa.
  if (read !== last) {
    setRead(last);
    const shown = events.findLast(
      (event): event is BattleEvent =>
        event.id > read &&
        event.type === "battle" &&
        [event.attack.player, event.defense.player].some((id) => id !== null && people[id]),
    );
    if (shown) setBattle(shown);
  }
  const heard = useRef(read);
  useEffect(() => {
    const fresh = events.filter((event) => event.id > heard.current);
    heard.current = events.at(-1)?.id ?? 0;
    play(newsCues(fresh, people, holder));
  }, [events, people, holder]);
  return [battle, useCallback(() => setBattle(null), [])];
}

/** Si los dos bandos de la batalla en curso los llevan personas. */
export function isShared({ battle, active, sectors }: GameState, humans: boolean[]): boolean {
  const defender = battle && sectors[battle.to].owner;
  return typeof defender === "number" && humans[active] && humans[defender];
}

/**
 * A quién hay que darle el dispositivo, que ahora tiene `holder`. Si no lo tiene nadie, como al
 * recargar, y juega la IA, a la siguiente persona: la pantalla no enseña lo de la IA mientras.
 */
export function handoffTo(
  state: GameState,
  humans: boolean[],
  holder: PlayerId | null,
): PlayerId | null {
  // Elegir pecado es público: el dispositivo no cambia de manos.
  if (pickerOf(state) !== null) return null;
  const turnOf = decider(state);
  if (humans[turnOf]) return holder === turnOf ? null : turnOf;
  if (holder !== null) return null;
  const nextFrom = (from: PlayerId) =>
    state.players.find(({ id }) => id >= from && humans[id])?.id ?? null;
  return nextFrom(state.active) ?? nextFrom(0);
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
  const handoff = over || battle ? null : handoffTo(state, humans, holder);
  const gathered = !over && severalHumans && pickerOf(state) !== null;
  const viewer = gathered ? (humans[turnOf] ? turnOf : onlyHuman) : (holder ?? handoff ?? turnOf);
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

  // Después de elegir, nadie sabe quién tiene el dispositivo.
  useEffect(() => {
    if (gathered) setHolder(null);
  }, [gathered]);

  useEffect(() => saveMatch(over ? null : match), [match, over]);

  // La partida espera a la persona atacada, y el motor no lo anota.
  const attacked = state.battle?.rounds.length === 0 && humans[turnOf] && turnOf !== state.active;
  useEffect(() => {
    if (attacked) play(["attacked"]);
  }, [attacked]);

  useEffect(() => {
    if (over || battle || handoff !== null || humans[turnOf]) return;
    const wait = state.battle
      ? isArriving(state.battle)
        ? AI_ARRIVAL
        : AI_DELAY.fast
      : AI_DELAY[pace];
    // Hasta que acaba la ronda de una batalla no hay nada que seguir.
    const timer = setTimeout(() => dispatch(chooseAction(viewFor(state, turnOf), skill)), wait);
    return () => clearTimeout(timer);
  }, [state, humans, skill, turnOf, over, battle, handoff, pace, dispatch]);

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
    gathered,
    takeDevice: () => setHolder(handoff),
    closeBattle,
    dispatch,
    undo: myTurn && match.past?.length ? goBack : null,
    guide: match.guide,
    read: (id) =>
      setMatch((current) => ({ ...current, guide: current.guide && [...current.guide, id] })),
    stopGuide: () => setMatch((current) => ({ ...current, guide: undefined })),
  };
}
