import {
  type Action,
  countUnits,
  createGame,
  FACTION_IDS,
  type GameView,
  legalActions,
  MISSIONS,
  type MissionId,
  missionProgress,
  type PublicState,
  pickerOf,
  RULES,
  type Sector,
} from "../engine/index.ts";
import type { Match } from "./storage.ts";
import { cardPriceText, MISSION_TEXT, resourceText, TAB_TEXT, type Tab } from "./text.ts";

/** Las lecciones de la primera partida, en orden. */
export const LESSON_IDS = [
  "goal",
  "sin",
  "march",
  "build",
  "recruit",
  "end",
  "spin",
  "missions",
  "battle",
  "cards",
  "borrow",
  "research",
  "duel",
  "claim",
  "farewell",
] as const;
export type LessonId = (typeof LESSON_IDS)[number];

/** Lo que la persona tiene delante: de eso depende qué toca hacer ahora. */
export interface Desk {
  view: GameView;
  myTurn: boolean;
  sector: Sector | null;
  /** El sector tiene tropas listas: tocar un destino las mueve. */
  ready: boolean;
  tab: Tab;
  /** Hay una marcha pendiente de confirmar. */
  confirming: boolean;
}

interface Lesson {
  title: string;
  text: string;
  /** Qué acción la cumple. Sin esto, la lección solo se lee. */
  wants?: (state: PublicState, action: Action) => boolean;
  /** Qué acción lleva hasta la que la cumple, si no se puede hacer directamente. */
  leads?: (state: PublicState, action: Action) => boolean;
  /** Qué tocar ahora. */
  now: (desk: Desk) => string;
  /** Qué hacer si la acción no se puede hacer todavía. */
  blocked?: string;
  /** Pestaña que hay que tener abierta. */
  tab?: Tab;
}

/** La misión a la vista que más avanzada llevas. */
function nearest(view: GameView): MissionId {
  const mine = view.players[view.viewer].missions.filter((id): id is MissionId => id !== null);
  const share = (id: MissionId) => missionProgress(view, view.viewer, id) / MISSIONS[id].target;
  return [...mine, ...view.missions].reduce((best, id) => (share(id) > share(best) ? id : best));
}
const nearestText = ({ view }: Desk) => {
  const id = nearest(view);
  const { name, goal } = MISSION_TEXT[id];
  const { target } = MISSIONS[id];
  const progress = missionProgress(view, view.viewer, id);
  const state = progress < target ? `Llevas ${progress} de ${target}.` : "Ya la tienes lista.";
  return `La que tienes más cerca es ${name}. ${goal} ${state}`;
};

const addTroops = "En Marchar, más abajo, añade tropas con +.";

/** Ahí hay un guardián. De los sectores ocultos, solo los del borde no lo tienen. */
const isGuarded = ({ guardian, revealed, ring }: Sector) => (revealed ? guardian > 0 : ring < 3);

/** La batalla en curso es entre dos demonios con tropas. */
const isDuel = ({ battle, sectors }: PublicState) =>
  battle !== null && battle.guards === 0 && sectors[battle.to].owner !== null;

const pickArmy =
  (target: string): Lesson["now"] =>
  ({ sector, ready }) =>
    !sector ? "Toca un sector con tropas, de los que brillan." : ready ? target : addTroops;

export const LESSONS: Record<LessonId, Lesson> = {
  goal: {
    title: "Eres Baal",
    text: `Gana quien tenga más Dominio cuando alguien llegue a ${RULES.dominionGoal}. Sale de cumplir misiones y de tener el Trono, en el centro.`,
    now: () => "Tu ciudadela es el sector del borde con tus tropas.",
  },
  sin: {
    title: "Elige pecado",
    text: "Cada ronda eliges uno, y te ayuda en tu turno. Los que no gastan acción te dejan hacer más cosas.",
    wants: (_, action) => action.type === "pick",
    now: () => "Pulsa Elegir pecado.",
  },
  march: {
    title: "Marcha",
    text: "Un sector es tuyo desde que entras, y en cada cosecha te da lo que marca. Los del borde no tienen guardián.",
    wants: (state, action) =>
      action.type === "march" && state.sectors[action.to].owner !== state.active,
    now: ({ sector, ready }) =>
      !sector
        ? "Toca tu ciudadela, que brilla."
        : ready
          ? "Toca un sector iluminado del borde."
          : addTroops,
    blocked:
      "Tus tropas no llegan a ningún sector nuevo. Acaba el turno: al girar los anillos cambian tus vecinos.",
  },
  build: {
    title: "Construye",
    text: `Los edificios cuestan azufre. La Mina da ${RULES.mineYield} más en cada cosecha, y los primeros te los da ya.`,
    wants: (_, action) => action.type === "build" && action.building === "mine",
    now: ({ sector }) =>
      sector ? "Elige Mina, más abajo." : "Toca el sector que brilla, el que has conquistado.",
    blocked:
      "La Mina necesita azufre y un pozo o un filón tuyo sin edificio. Si falta azufre, acaba el turno para cosechar; si falta sitio, conquista uno.",
  },
  recruit: {
    title: "Invoca",
    text: `Las tropas cuestan almas y salen en tu ciudadela. Caben ${RULES.stackLimit} por sector. El Coloso y el Cerbero son los que más matan, y el Diablillo los ayuda. Mezclarlos mejora tus tácticas.`,
    wants: (_, action) => action.type === "recruit",
    now: ({ sector }) =>
      sector ? "Más abajo, añade tropas con + y pulsa Invocar." : "Toca tu ciudadela, que brilla.",
    blocked:
      "Te faltan almas o sitio en la ciudadela. Si faltan almas, acaba el turno para cosechar; si falta sitio, saca tropas de allí.",
  },
  end: {
    title: "Acaba el turno",
    text: `Tienes ${RULES.actionsPerTurn} acciones por turno: son las marcas junto a tus almas y tu azufre. Puedes acabar aunque te sobren.`,
    wants: (_, action) => action.type === "endTurn",
    now: () => "Pulsa Acabar turno.",
  },
  spin: {
    title: "El infierno gira",
    text: "Al acabar cada ronda gira un anillo, con todas sus tropas y edificios. Cambian tus vecinos: a quién atacas y quién te ataca.",
    now: () =>
      "La rueda, junto al número de ronda, dice qué anillo girará. Tócala: con almas puedes cambiarlo.",
  },
  missions: {
    title: "Misiones",
    text: `Son lo que más Dominio da. Las públicas son de quien llegue antes, y las secretas, solo tuyas. Cumples ${RULES.claimsPerTurn[0]} por turno, sin gastar acción.`,
    now: nearestText,
    tab: "missions",
  },
  battle: {
    title: "Pelea",
    text: "Más allá del borde, cada sector oculto tiene un guardián, y entrar es pelear. Cada tropa que llevas es un dado.",
    // Un Bastión rival sin tropas también lucha con dados de guardián, pero tiene dueño.
    wants: ({ battle, sectors }, action) =>
      battle !== null &&
      battle.guards > 0 &&
      sectors[battle.to].owner === null &&
      action.type === "tactic",
    leads: ({ sectors }, action) => action.type === "march" && isGuarded(sectors[action.to]),
    now: pickArmy("Lleva todas las tropas que puedas y toca un sector de dentro."),
    blocked: "Tus tropas no llegan a ningún guardián: acércalas al anillo medio.",
  },
  cards: {
    title: "Cartas",
    text: `Cambian el tablero y las reglas. Se compran a ciegas por ${cardPriceText("baal")}, sin gastar acción. Jugarlas no cuesta nada, pero gasta una acción.`,
    wants: (_, action) => action.type === "buy" || action.type === "card",
    now: () => "Juega tu carta o pulsa Comprar carta.",
    blocked: "Te faltan almas o azufre para comprar una: acaba el turno para cosechar más.",
    tab: "hand",
  },
  borrow: {
    title: "Usa el pecado de un rival",
    text: `Una vez por turno puedes usar el de otro demonio. Le pagas ${resourceText("souls", RULES.sinPrice)} y hace el mismo efecto que el tuyo.`,
    wants: (_, action) => action.type === "borrow",
    now: ({ sector }) =>
      sector
        ? "Cierra el sector y abre Usar el pecado de un rival."
        : "Abre Usar el pecado de un rival y elige uno.",
    blocked: "Te faltan almas: acaba el turno para cosechar más.",
  },
  research: {
    title: "Investiga",
    text: "Cada nivel de tecnología abre un edificio especial, mejora un tipo de tropa o te ahorra acciones. Con Guerra I puedes levantar el Coliseo; con Industria I, la Forja.",
    wants: (_, action) => action.type === "research",
    now: () => "Elige una rama y pulsa Investigar.",
    blocked: `El primer nivel cuesta ${RULES.techCost[0]} azufre. Acaba el turno para cosechar más.`,
    tab: "research",
  },
  duel: {
    title: "Ataca a un demonio",
    text: `La batalla dura hasta ${RULES.battleRounds} rondas, y en cada una eliges otra táctica. Para conquistar tienes que matar a todos los que defienden.`,
    wants: (state, action) => isDuel(state) && action.type === "tactic",
    leads: (state, action) => {
      if (action.type !== "march") return false;
      const { owner, units } = state.sectors[action.to];
      return owner !== null && owner !== state.active && countUnits(units) > 0;
    },
    now: pickArmy(
      "Toca un sector rival con tropas. El número dice cuántas veces de cada 100 se gana.",
    ),
    blocked:
      "No llegas a ningún sector rival con tropas. Acércate, o acaba el turno: al girar los anillos cambian tus vecinos.",
  },
  claim: {
    title: "Cumple una misión",
    text: "Cuando una está lista, aparece un botón amarillo. Cúmplela en tu turno, antes de que otro se lleve las públicas.",
    wants: (_, action) => action.type === "claim",
    now: () => "Pulsa el botón amarillo Cumplir.",
  },
  farewell: {
    title: "Ya sabes jugar",
    text: "Lo demás se aprende sobre la marcha: edificios especiales, tácticas y cartas que giran los anillos.",
    now: () =>
      "Toca un sector, un demonio, tus recursos o la rueda para saber qué es. El resto está en Reglas, al final de la pantalla.",
  },
};

/** Tablero de la primera partida: junto a la ciudadela de Baal hay un pozo y un filón. */
const GUIDE_SEED = 134;

export const guidedMatch = (): Match => ({
  state: createGame({ seed: GUIDE_SEED, factions: FACTION_IDS }),
  humans: [true, false, false, false],
  skill: "easy",
  guide: [],
});

export const lessonOf = (learned: LessonId[]) => LESSON_IDS.find((id) => !learned.includes(id));

/** Lo aprendido tras una acción de la persona, también si se adelanta a la guía. */
export const learn = (learned: LessonId[], before: PublicState, action: Action): LessonId[] => [
  ...learned,
  ...LESSON_IDS.filter((id) => !learned.includes(id) && LESSONS[id].wants?.(before, action)),
];

/** Qué hay que hacer ahora y qué sectores tienen que brillar. */
export function promptOf(id: LessonId, desk: Desk): { now: string; hints: number[] } {
  const { view, myTurn, sector, ready, confirming } = desk;
  const { wants, leads = wants, now, blocked, tab } = LESSONS[id];
  const say = (text: string, hints: number[] = []) => ({ now: text, hints });
  const spent = view.actionsLeft === 0;

  if (!myTurn) return say("Juegan tus rivales. Espera tu turno.");
  if (pickerOf(view) !== null && id !== "goal")
    return say("Antes de los turnos se elige pecado: pulsa Elegir pecado.");
  if (confirming) return say("Confirma la marcha o cancélala, más abajo.");

  const options = legalActions(view).filter((action) => leads?.(view, action));
  if (wants && options.length === 0) {
    if (id === "claim") {
      const next = spent ? " Acaba el turno y sigue en el próximo." : "";
      return say(`Todavía no tienes ninguna lista. ${nearestText(desk)}${next}`);
    }
    return say(spent ? "No te quedan acciones: pulsa Acabar turno." : (blocked ?? now(desk)));
  }

  if (tab && sector) return say(`Cierra el sector y abre ${TAB_TEXT[tab]}.`);
  if (tab && tab !== desk.tab) return say(`Abre ${TAB_TEXT[tab]}, debajo.`);

  const from = new Set(
    options.flatMap((action) =>
      action.type === "march" ? [action.from] : "sector" in action ? [action.sector] : [],
    ),
  );
  if (sector && from.size > 0 && !from.has(sector.id))
    return ready
      ? say("Cierra el sector elegido, más abajo.")
      : say("Toca uno de los sectores que brillan.", [...from]);
  return say(now(desk), sector ? [] : [...from]);
}
