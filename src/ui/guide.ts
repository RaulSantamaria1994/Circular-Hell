import {
  type Action,
  createGame,
  FACTION_IDS,
  type GameView,
  isDefended,
  legalActions,
  MISSIONS,
  type MissionId,
  missionProgress,
  type PublicState,
  RULES,
  type Sector,
} from "../engine/index.ts";
import type { Tab } from "./plan.ts";
import type { Match } from "./storage.ts";
import { MISSION_TEXT, resourceText } from "./text.ts";

/** Las lecciones de la primera partida, en orden. */
export const LESSON_IDS = [
  "goal",
  "march",
  "build",
  "recruit",
  "end",
  "spin",
  "missions",
  "battle",
  "cards",
  "research",
  "claim",
  "farewell",
] as const;
export type LessonId = (typeof LESSON_IDS)[number];

/** Lo que la persona tiene delante: de eso depende qué toca hacer ahora. */
export interface Desk {
  view: GameView;
  myTurn: boolean;
  sector: Sector | null;
  tab: Tab;
  /** Hay un ataque pendiente de confirmar. */
  confirming: boolean;
}

interface Lesson {
  title: string;
  text: string;
  /** Qué acción la cumple. Sin esto, la lección solo se lee. */
  wants?: (state: PublicState, action: Action) => boolean;
  /** Qué tocar ahora. */
  now: (desk: Desk) => string;
  /** Qué hacer si la acción no se puede hacer todavía. */
  blocked?: string;
  /** Pestaña en la que se hace. */
  tab?: Tab;
}

const toTab = (name: string, then: string, wanted: Tab) => (desk: Desk) =>
  desk.sector
    ? `Cierra el sector y abre ${name}.`
    : desk.tab === wanted
      ? then
      : `Abre ${name}, debajo.`;

/** La misión a la vista que más avanzada llevas. */
function nearest(view: GameView): MissionId {
  const mine = view.players[view.viewer].missions.filter((id): id is MissionId => id !== null);
  const share = (id: MissionId) => missionProgress(view, view.viewer, id) / MISSIONS[id].target;
  return [...mine, ...view.missions].reduce((best, id) => (share(id) > share(best) ? id : best));
}
const nearestText = ({ view }: Desk) => {
  const id = nearest(view);
  const { name, goal } = MISSION_TEXT[id];
  const progress = missionProgress(view, view.viewer, id);
  return `La que tienes más cerca es ${name}. ${goal} Llevas ${progress} de ${MISSIONS[id].target}.`;
};

/** Entrar ahí es pelear. De los sectores ocultos, solo los del borde no tienen guardián. */
const isBattle = (state: PublicState, to: number) => {
  const target = state.sectors[to];
  if (target.owner === state.active) return false;
  return target.revealed ? isDefended(target, state.active) : target.ring < 3;
};

export const LESSONS: Record<LessonId, Lesson> = {
  goal: {
    title: "Eres Baal",
    text: `Gana quien tenga más Dominio cuando alguien llegue a ${RULES.dominionGoal}. Sale de cumplir misiones y de tener el Trono, en el centro.`,
    now: () => "Tu ciudadela es el sector del borde con tus tropas.",
  },
  march: {
    title: "Marcha",
    text: "Un sector es tuyo desde que entras, y en cada cosecha te da lo que marca. Los del borde no tienen guardián.",
    wants: (state, action) =>
      action.type === "march" && state.sectors[action.to].owner !== state.active,
    now: ({ sector, confirming }) =>
      confirming
        ? "Pulsa Entrar, más abajo."
        : sector
          ? "Toca un sector iluminado del borde."
          : "Toca tu ciudadela, que brilla.",
    blocked: "Tus tropas no llegan a ningún sector libre.",
  },
  build: {
    title: "Construye",
    text: `Los edificios cuestan azufre. La Mina da ${RULES.mineYield} más en cada cosecha, y los primeros te los da ya.`,
    wants: (_, action) => action.type === "build" && action.building === "mine",
    now: ({ sector }) =>
      sector ? "Elige Mina, más abajo." : "Toca el sector que brilla, el que has conquistado.",
    blocked: "Para la Mina necesitas azufre y un pozo o un filón tuyo sin edificio.",
  },
  recruit: {
    title: "Invoca",
    text: `Las tropas cuestan almas y salen en tu ciudadela. Caben ${RULES.stackLimit} por sector.`,
    wants: (_, action) => action.type === "recruit",
    now: ({ sector }) =>
      sector ? "Más abajo, añade tropas con + y pulsa Invocar." : "Toca tu ciudadela, que brilla.",
    blocked: "Te faltan almas o sitio en la ciudadela.",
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
    now: () => "La rueda, junto al número de ronda, dice qué anillo girará.",
  },
  missions: {
    title: "Misiones",
    text: `Son lo que más Dominio da. Las públicas son de quien llegue antes, y las secretas, solo tuyas. Cumples ${RULES.claimsPerTurn[0]} por turno, sin gastar acción.`,
    now: nearestText,
    tab: "missions",
  },
  battle: {
    title: "Pelea",
    text: "Cada bando suma el daño de sus tropas y un dado. Gana la suma mayor, y el empate es de quien defiende. En el anillo medio siempre hay un guardián.",
    wants: (state, action) => action.type === "march" && isBattle(state, action.to),
    now: ({ sector, confirming }) =>
      confirming
        ? "Confírmalo, más abajo."
        : sector
          ? "Lleva todas las tropas que puedas y toca un sector de dentro."
          : "Toca un sector con tropas, de los que brillan.",
    blocked: "Tus tropas no llegan a ningún enemigo: acércalas al anillo medio.",
  },
  cards: {
    title: "Cartas",
    text: `Robas una en cada cosecha. Puedes jugarla o quemarla para ganar ${resourceText("souls", RULES.burnGain)} o ${RULES.burnGain} azufre. Quemar no gasta acción.`,
    wants: (_, action) => action.type === "burn" || action.type === "card",
    now: toTab("Cartas", "Juega o quema una carta. Las de batalla se guardan para pelear.", "hand"),
    blocked: "No te quedan cartas: robas una en la próxima cosecha.",
    tab: "hand",
  },
  research: {
    title: "Investiga",
    text: "Cada nivel de tecnología abre un edificio especial o una tropa nueva. Con Guerra I puedes levantar el Coliseo; con Industria I, la Forja.",
    wants: (_, action) => action.type === "research",
    now: toTab("Tecnología", "Elige una rama y pulsa Investigar.", "research"),
    blocked: `El primer nivel cuesta ${RULES.techCost[0]} azufre. Quema una carta o acaba el turno para cosechar más.`,
    tab: "research",
  },
  claim: {
    title: "Cumple una misión",
    text: "Cuando una está lista, aparece un botón amarillo. Cúmplela en tu turno, antes de que otro se lleve las públicas.",
    wants: (_, action) => action.type === "claim",
    now: () => "Pulsa el botón amarillo Cumplir.",
    tab: "missions",
  },
  farewell: {
    title: "Ya sabes jugar",
    text: "Lo demás se aprende sobre la marcha: edificios especiales, tropas nuevas y cataclismos que giran los anillos.",
    now: () => "Lo tienes todo en Reglas, al final de la pantalla.",
  },
};

/** Tablero de la primera partida: junto a la ciudadela de Baal hay un pozo y un filón. */
const GUIDE_SEED = 823;

export const guidedMatch = (): Match => ({
  state: createGame({ seed: GUIDE_SEED, factions: FACTION_IDS }),
  humans: [true, false, false, false],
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
  const { view, myTurn, sector } = desk;
  const { wants, now, blocked } = LESSONS[id];
  if (!myTurn) return { now: "Juegan tus rivales. Espera tu turno.", hints: [] };
  if (!wants) return { now: now(desk), hints: [] };
  const options = legalActions(view).filter((action) => wants(view, action));
  if (options.length === 0) {
    if (id === "claim") return { now: nearestText(desk), hints: [] };
    if (view.actionsLeft === 0)
      return { now: "No te quedan acciones: pulsa Acabar turno.", hints: [] };
    return { now: blocked ?? now(desk), hints: [] };
  }
  const from = new Set(
    options.flatMap((action) =>
      action.type === "march" ? [action.from] : "sector" in action ? [action.sector] : [],
    ),
  );
  if (sector && from.size > 0 && !from.has(sector.id))
    return { now: "Toca uno de los sectores que brillan.", hints: [...from] };
  return { now: now(desk), hints: sector ? [] : [...from] };
}
