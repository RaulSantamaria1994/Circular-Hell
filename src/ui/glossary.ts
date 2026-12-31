// Todos los símbolos del juego, por grupos, con una línea cada uno.
import { BUILDING_IDS, BUILDINGS, RULES, type SinId, type Terrain } from "../engine/index.ts";
import { USE_TEXT } from "./help.ts";
import type { Drawable } from "./icons.tsx";
import {
  BUILDING_TEXT,
  CARD_TEXT,
  FACTION_TEXT,
  resourceText,
  SIN_TEXT,
  UNIT_TEXT,
} from "./text.ts";

type Meaning = [name: string, line: string];

/** El edificio especial que admite un terreno. */
const special = (terrain: Terrain) => {
  const id = BUILDING_IDS.find(
    (id) => BUILDINGS[id].terrains?.includes(terrain) && BUILDINGS[id].special,
  );
  return id ? `Admite el edificio ${BUILDING_TEXT[id].name}.` : "";
};
const building = (id: keyof typeof BUILDING_TEXT): Meaning => [
  BUILDING_TEXT[id].name,
  BUILDING_TEXT[id].effects[0],
];
const card = (id: keyof typeof CARD_TEXT): Meaning => [CARD_TEXT[id].name, CARD_TEXT[id].effect];
const unit = (id: keyof typeof UNIT_TEXT): Meaning => [
  UNIT_TEXT[id].name,
  `Tira el dado ${UNIT_TEXT[id].die}. ${UNIT_TEXT[id].note}`,
];
const demon = (id: keyof typeof FACTION_TEXT): Meaning => [
  FACTION_TEXT[id].name,
  FACTION_TEXT[id].passive,
];
const sin = (id: SinId): Meaning => [SIN_TEXT[id].name, SIN_TEXT[id].effect];

/** Qué significa cada dibujo. Un dibujo nuevo sin explicar no compila. */
export const MEANING: Record<Drawable, Meaning> = {
  souls: ["Almas", `${USE_TEXT.souls} En un sector, un pozo que las da.`],
  brimstone: ["Azufre", `${USE_TEXT.brimstone} En un sector, un filón que lo da.`],
  dominion: ["Dominio", USE_TEXT.dominion],
  cards: ["Cartas", USE_TEXT.cards],
  action: [
    "Acciones",
    `Tienes ${RULES.actionsPerTurn} por turno. Cada rombo lleno es una que te queda.`,
  ],
  power: [
    "Poderes",
    "Ayudan a un demonio toda la partida. Hay una sola copia de cada uno, y se compran con azufre.",
  ],
  spin: ["Giro", "El anillo que va a girar y hacia dónde."],
  undo: [
    "Deshacer",
    "Quita tu última acción, si no ha salido nada al azar ni se ha descubierto un sector.",
  ],

  unknown: [
    "Sector oculto",
    "Se descubre cuando alguien entra. Junto a la rueda, abre su explicación.",
  ],
  guardian: [
    "Guardián",
    "Hay que vencerlo para entrar. El número es su fuerza: los dados que tira.",
  ],
  citadel: [
    "Ciudadela",
    `La casa de un demonio. Nadie más puede entrar. Da ${resourceText("souls", RULES.citadelSouls)} y ${resourceText("brimstone", RULES.citadelBrimstone)} en cada cosecha.`,
  ],
  throne: ["Trono", `Da ${RULES.throneDominion} de Dominio en cada cosecha. ${special("throne")}`],
  bones: ["Osario", `Da almas. ${special("bones")}`],
  crater: ["Cráter", `Da azufre. ${special("crater")}`],
  ruins: ["Ruinas", `Dan cartas. ${special("ruins")}`],

  imp: unit("imp"),
  colossus: unit("colossus"),
  hound: unit("hound"),

  mine: building("mine"),
  bastion: building("bastion"),
  portal: building("portal"),
  altar: building("altar"),
  arena: building("arena"),
  forge: building("forge"),
  pandemonium: building("pandemonium"),

  trident: ["Tridente", "Un ataque. Mata una tropa del rival si ningún escudo lo detiene."],
  shield: ["Escudo", "Una defensa. Detiene un ataque."],
  horn: ["Cuerno", "Un apoyo. Si ninguna táctica vence, decide quién tiene la superioridad."],
  miss: ["Hueso roto", "Un fallo. No hace nada."],

  pride: sin("pride"),
  greed: sin("greed"),
  lust: sin("lust"),
  envy: sin("envy"),
  gluttony: sin("gluttony"),
  wrath: sin("wrath"),
  sloth: sin("sloth"),

  chain: card("chain"),
  bridge: card("bridge"),
  anchor: card("anchor"),
  eclipse: card("eclipse"),
  truce: card("truce"),

  baal: demon("baal"),
  mammon: demon("mammon"),
  belcebu: demon("belcebu"),
  leviatan: demon("leviatan"),
};

export const GLOSSARY: { title: string; intro?: string; icons: Drawable[] }[] = [
  {
    title: "Recursos y turno",
    icons: ["souls", "brimstone", "dominion", "cards", "action", "power", "spin", "undo"],
  },
  {
    title: "Pecados",
    intro: "Cada ronda, cada demonio elige uno distinto.",
    icons: ["pride", "greed", "lust", "envy", "gluttony", "wrath", "sloth"],
  },
  {
    title: "Sectores",
    intro:
      "El número junto al dibujo es lo que da el sector en cada cosecha. El borde tiene el color de su dueño. Los sectores con el marco amarillo se pueden tocar para lo que estás haciendo.",
    icons: ["unknown", "guardian", "citadel", "throne", "bones", "crater", "ruins"],
  },
  {
    title: "Tropas",
    intro:
      "El fondo de cada ficha es el color de su dado. Son de quien domina el sector, y el número dice cuántas hay. Un aro dorado indica que están mejoradas.",
    icons: ["imp", "colossus", "hound"],
  },
  {
    title: "Edificios",
    intro: "En el tablero van en un cuadrado: claro, el nivel I, y amarillo, el nivel II.",
    icons: ["mine", "bastion", "portal", "altar", "arena", "forge", "pandemonium"],
  },
  {
    title: "Dados",
    intro:
      "Con una raya entre dos símbolos, vale solo uno. Un dado apagado no cuenta: se lo ha quitado la táctica del rival.",
    icons: ["trident", "shield", "horn", "miss"],
  },
  {
    title: "Cartas en curso",
    intro: "Su marca en el tablero tiene el color de quien la jugó.",
    icons: ["chain", "bridge", "anchor", "eclipse", "truce"],
  },
  { title: "Demonios", icons: ["baal", "mammon", "belcebu", "leviatan"] },
];
