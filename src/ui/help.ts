// Explica lo que se ve en la partida: sectores, demonios y la rueda. Los números salen de los datos.
import {
  BUILDING_IDS,
  BUILDINGS,
  type BuildingId,
  buildingFits,
  countUnits,
  eliteOf,
  type GameView,
  guardsOf,
  inTruce,
  isDefended,
  isWheelHeld,
  leadingSpin,
  nextHarvest,
  noUnits,
  type Player,
  type PlayerId,
  RULES,
  type Sector,
  secretLimit,
  sinOf,
  TECH_BRANCHES,
  type Terrain,
  TILES,
  turnActions,
  UNIT_TYPES,
  type UnitType,
  wallsOf,
  yieldOf,
} from "../engine/index.ts";
import type { Drawable } from "./icons.tsx";
import {
  BUILDING_TEXT,
  CARD_TEXT,
  capital,
  cardPriceText,
  LEVEL_TEXT,
  listText,
  needText,
  playerName,
  plural,
  RING_TEXT,
  resourceText,
  SIN_TEXT,
  sectorName,
  spinText,
  TECH_TEXT,
  techUnlock,
  UNIT_TEXT,
  unitsText,
} from "./text.ts";

/** Una explicación: lo que siempre se lee y lo que se despliega. */
export interface Note {
  icon: Drawable;
  title: string;
  line: string;
  more: string[];
}

/** El motivo que comparten todas las opciones, para decirlo una vez, o `null` si no es el mismo. */
export const sharedReason = (reasons: (string | null)[]) =>
  reasons.length > 1 && reasons.every((reason) => reason === reasons[0]) ? reasons[0] : null;

const TERRAIN_TEXT: Record<Terrain, string> = {
  throne: "el Trono",
  citadel: "una ciudadela",
  souls: "un pozo de almas",
  brimstone: "un filón de azufre",
  ruins: "unas ruinas",
  bones: "un osario",
  crater: "un cráter",
};
/** Por qué no se puede hacer algo, cuando hay varios botones a la vista. */
export const because = (what: string, reason: string | null) =>
  reason && `${what}: ${lower(reason)}`;

/** Para qué sirve cada recurso. */
export const USE_TEXT = {
  souls: "Las almas pagan tropas, cartas, el pecado de un rival y pujas por la rueda.",
  brimstone: "El azufre paga edificios, tecnología y cartas.",
  dominion: "Gana la partida quien tenga más Dominio.",
  cards: `Las cartas cambian el tablero o las reglas. Caben ${RULES.handLimit} en la mano.`,
};
const goalText = `La partida acaba al terminar la ronda en la que alguien llega a ${RULES.dominionGoal} de Dominio, o la ronda ${RULES.maxRounds}.`;
const routText =
  "Se va si pierde todos sus dados o si pierde más que tú, y te queda alguna tropa. Si no, se queda con toda su fuerza.";

/** Lo que da un sector a su dueño y para qué sirve. */
function terrainNote(sector: Sector, terrain: Terrain, title: string): Note {
  const [gain, use] = {
    throne: [`${RULES.throneDominion} Dominio`, USE_TEXT.dominion],
    citadel: [
      `${resourceText("souls", RULES.citadelSouls)} y ${resourceText("brimstone", RULES.citadelBrimstone)}`,
      `${USE_TEXT.souls} ${USE_TEXT.brimstone}`,
    ],
    souls: [resourceText("souls", yieldOf(sector)), USE_TEXT.souls],
    bones: [resourceText("souls", yieldOf(sector)), USE_TEXT.souls],
    brimstone: [resourceText("brimstone", yieldOf(sector)), USE_TEXT.brimstone],
    crater: [resourceText("brimstone", yieldOf(sector)), USE_TEXT.brimstone],
    ruins: [plural(yieldOf(sector), "carta", "cartas"), USE_TEXT.cards],
  }[terrain];
  const more = [`Lo recibe su dueño al empezar cada turno suyo. ${use}`];
  if (terrain === "citadel") more.push("Aquí se invocan tropas, y no se construye.");
  else if (!sector.building) more.push(...roomText(sector));
  return { icon: terrain, title, line: `Da ${gain} en cada cosecha.`, more };
}

/** Los edificios que admite un sector, con lo que pide cada especial. */
function roomText(sector: Sector): string[] {
  const fits = BUILDING_IDS.filter((id) => buildingFits(sector, id));
  const names = (ids: BuildingId[]) => ids.map((id) => BUILDING_TEXT[id].name);
  const special = fits.filter((id) => BUILDINGS[id].special);
  return [
    `Admite un edificio: ${listText(names(fits), "o")}.`,
    ...special.map((id) => {
      const { tech } = BUILDINGS[id];
      const needs = tech ? ` Para construirlo hace falta ${needText(tech)}.` : "";
      return `${BUILDING_TEXT[id].name}: ${lower(BUILDING_TEXT[id].effects[0])}${needs}`;
    }),
  ];
}
export const lower = (text: string) => text.charAt(0).toLowerCase() + text.slice(1);

/** La misma nota sobre cómo se entra en un sector, que espera si lo protege una Tregua. */
const closed = (view: GameView, sector: Sector, note: Note): Note =>
  inTruce(view, sector) && sector.owner !== view.viewer
    ? {
        ...note,
        line: "No puedes entrar mientras dure la Tregua.",
        more: [`Al acabar la Tregua: ${lower(note.line)}`, ...note.more],
      }
    : note;

/** Lo que puede haber en un sector oculto: las losetas de su anillo. */
function hiddenNotes(view: GameView, sector: Sector): Note[] {
  const { ring } = sector;
  if (ring === 0) return [];
  const terrains = [...new Set(TILES[ring].map(({ terrain }) => TERRAIN_TEXT[terrain]))];
  const strengths = [...new Set(TILES[ring].map(({ guardian }) => guardian))].sort((a, b) => a - b);
  const safe = strengths.every((strength) => strength === 0);
  return [
    {
      icon: "unknown",
      title: "Qué puede salir",
      line: "Se descubre cuando alguien entra.",
      more: [
        `En el ${RING_TEXT[ring]} puede ser ${listText(terrains, "o")}.`,
        "Cuanto más dentro, más suele dar.",
      ],
    },
    safe
      ? closed(view, sector, {
          icon: "guardian",
          title: "Sin guardián",
          line: "Es tuyo al entrar.",
          more: [`En el ${RING_TEXT[ring]} no hay guardianes.`],
        })
      : guardianNote(listText(strengths.map(String), "o"), "tantos dados de Coloso como su fuerza"),
  ];
}

const guardianNote = (strength: string, dice: string): Note => ({
  icon: "guardian",
  title: `Guardián de fuerza ${strength}`,
  line: "Hay que vencerlo para quedarse el sector.",
  more: [`Tira ${dice} y juega una táctica al azar. La batalla dura una sola ronda.`, routText],
});

function buildingNote({ level }: Sector, building: BuildingId): Note {
  const { name, effects } = BUILDING_TEXT[building];
  const more: string[] = [];
  if (building === "mine") more.push("Ya está contado en lo que da el sector.");
  if (building !== "bastion")
    more.push(
      `Da ${plural(level * RULES.buildingDefense, "escudo", "escudos")} a las tropas que defienden el sector, solo en la primera ronda.`,
    );
  if (level < 2)
    more.push(
      `Mejorarlo a nivel II cuesta ${resourceText("brimstone", BUILDINGS[building].cost)}. ${effects[1]}`,
    );
  more.push("Si otro demonio conquista el sector, se queda con el edificio y su nivel.");
  return {
    icon: building,
    title: `${name}, nivel ${LEVEL_TEXT[level]}`,
    line: effects[level - 1],
    more,
  };
}

/** Cómo lucha cada tipo de tropa, contando las mejoras de su demonio. */
const troopLines = (player: Player, types: UnitType[]) =>
  types.map((type) => {
    const { name, die, note } = UNIT_TEXT[type];
    const best = eliteOf(player).includes(type)
      ? " Está mejorado: un fallo de su dado pasa a ser un ataque."
      : "";
    return `${name}: tira el dado ${die}. ${note}${best}`;
  });
const typesOf = (units: Sector["units"]) => UNIT_TYPES.filter((type) => units[type] > 0);

/** De quién es un sector descubierto y qué hace falta para quedárselo. */
function claimNote(view: GameView, sector: Sector): Note {
  const { owner, home, building } = sector;
  if (home !== null)
    return {
      icon: view.players[home].faction,
      title: "No se conquista",
      line: "Solo entra su dueño.",
      more: ["Por eso nadie queda eliminado."],
    };
  if (owner === null)
    return {
      icon: "trident",
      title: "Sin dueño",
      line: "Es tuyo al entrar, sin batalla.",
      more: ["Entras marchando con tropas desde un sector tuyo que sea vecino."],
    };
  const icon = view.players[owner].faction;
  if (owner === view.viewer)
    return {
      icon,
      title: "Es tuyo",
      line: "Hasta que entre otro demonio.",
      more: ["Sigue siendo tuyo aunque lo dejes vacío."],
    };
  const title = `Es de ${playerName(view, owner)}`;
  if (!isDefended(sector, view.viewer))
    return {
      icon,
      title,
      line: "Está sin defensa y es tuyo al entrar.",
      more: [building ? "Te quedas también su edificio." : "No hay batalla."],
    };
  const guards = guardsOf(sector);
  if (guards > 0)
    return {
      icon,
      title,
      line: "Sin tropas, su Bastión lucha solo.",
      more: [
        `Tira ${plural(guards, "dado", "dados")} de Coloso, suma ${plural(wallsOf(sector, 0), "escudo", "escudos")} y juega una táctica al azar. La batalla dura una sola ronda.`,
        "Lo conquistas si pierde todos sus dados o si pierde más que tú, y te queda alguna tropa.",
      ],
    };
  return {
    icon,
    title,
    line: "Para conquistarlo hay que matar a todos sus defensores.",
    more: [
      `Tienes ${RULES.battleRounds} rondas. Si queda algún defensor, tus tropas vivas vuelven al sector del que salieron.`,
    ],
  };
}

const turnText =
  "Con el anillo viajan tropas, edificios y dueños. Cambian los vecinos de dentro y de fuera, y no los del mismo anillo.";

function ringNote(view: GameView, { ring }: Sector): Note {
  const spin = leadingSpin(view);
  const next = spin.ring === ring && !isWheelHeld(view);
  return {
    icon: "spin",
    title: capital(RING_TEXT[ring]),
    line: next
      ? `Gira al acabar la ronda, ${spinText(spin.spin)}, si nadie puja más por otro giro.`
      : "Tal como va la rueda, no gira al acabar esta ronda.",
    more: [turnText, "También lo puede girar una carta o la habilidad de Leviatán."],
  };
}

/** Todo lo que hay en un sector, de lo que da a cómo se mueve. */
export function sectorNotes(view: GameView, sector: Sector): Note[] {
  const { terrain, guardian, building, units, owner, ring } = sector;
  const notes: Note[] = [];
  if (terrain === null) notes.push(...hiddenNotes(view, sector));
  else notes.push(terrainNote(sector, terrain, sectorName(view, sector)));
  if (guardian > 0)
    notes.push(guardianNote(String(guardian), `${plural(guardian, "dado", "dados")} de Coloso`));
  if (building) notes.push(buildingNote(sector, building));
  if (owner !== null && countUnits(units) > 0)
    notes.push({
      icon: typesOf(units)[0],
      title: unitsText(units),
      line: `En un sector caben ${RULES.stackLimit} tropas.`,
      more: troopLines(view.players[owner], typesOf(units)),
    });
  if (terrain !== null && guardian === 0) notes.push(closed(view, sector, claimNote(view, sector)));
  if (ring > 0) notes.push(ringNote(view, sector));
  return notes;
}

/** Cómo funcionan los pecados. */
export const sinText = [
  "Cada ronda, cada demonio elige un pecado distinto. Empieza quien tiene menos Dominio y, si empatan, quien juega más tarde.",
  "Hace efecto solo, al empezar su turno, después de la cosecha. Lo que no se usa se pierde al acabarlo.",
  `Una vez por turno se puede usar el pecado de un rival, pagándole ${resourceText("souls", RULES.sinPrice)}.`,
  `Cada pecado que nadie elige guarda ${resourceText("souls", RULES.sinSouls)} más en cada ronda. Se las queda todas quien lo elija después.`,
];

/** La ficha de un demonio. Solo cuenta lo que ven todos. */
export function demonNotes(view: GameView, id: PlayerId): Note[] {
  const player = view.players[id];
  const land = view.sectors.filter(({ owner }) => owner === id);
  const units = noUnits();
  for (const sector of land) for (const type of UNIT_TYPES) units[type] += sector.units[type];
  const types = typesOf(units);
  const harvest = nextHarvest(view, id);
  const known = TECH_BRANCHES.filter((branch) => player.tech[branch] > 0);
  const sin = sinOf(view, id);
  const gains = (amount: string) => `Su próxima cosecha da ${amount}.`;
  return [
    {
      icon: "dominion",
      title: `${player.dominion} de Dominio`,
      line: USE_TEXT.dominion,
      more: [
        `Sale de las misiones y del Trono, que da ${RULES.throneDominion} en cada cosecha.`,
        goalText,
      ],
    },
    {
      icon: sin ?? "unknown",
      title: sin ? SIN_TEXT[sin].name : "Sin pecado todavía",
      line: sin ? SIN_TEXT[sin].effect : "Lo elige al empezar la ronda.",
      more: sinText,
    },
    {
      icon: "souls",
      title: resourceText("souls", player.souls),
      line: USE_TEXT.souls,
      more: [gains(resourceText("souls", harvest.souls))],
    },
    {
      icon: "brimstone",
      title: resourceText("brimstone", player.brimstone),
      line: USE_TEXT.brimstone,
      more: [gains(resourceText("brimstone", harvest.brimstone))],
    },
    {
      icon: "action",
      title: `${plural(turnActions(view, id), "acción", "acciones")} por turno`,
      line: "Con ellas mueve tropas, construye e investiga.",
      more: [
        ...(id === view.viewer
          ? [
              "En tu turno son los rombos: uno lleno es una acción por gastar.",
              "La flecha deshace lo último que hiciste. No se deshace lo que tira dados, roba cartas o misiones o descubre un sector, ni nada anterior.",
            ]
          : []),
        "Gastan una acción marchar, invocar, construir, mejorar, investigar, jugar una carta y cambiar una misión secreta.",
        "No gastan acción comprar una carta ni cumplir una misión.",
        ...known
          .filter((branch) => player.tech[branch] === 3)
          .map((branch) => `Por ${TECH_TEXT[branch].last}: ${lower(TECH_TEXT[branch].free)}`),
      ],
    },
    {
      icon: types[0] ?? "imp",
      title: types.length > 0 ? unitsText(units) : "Sin tropas",
      line: `Domina ${plural(land.length, "sector", "sectores")}.`,
      more: [
        ...troopLines(player, types),
        "Se invocan en la ciudadela o en un Portal, y se pagan con almas.",
      ],
    },
    {
      icon: "tech",
      title:
        known.length > 0
          ? listText(
              known.map((branch) => `${TECH_TEXT[branch].name} ${LEVEL_TEXT[player.tech[branch]]}`),
              "y",
            )
          : "Sin tecnología",
      line: "Permite edificios especiales y mejora tropas.",
      more: [
        ...known.flatMap((branch) =>
          ([1, 2, 3] as const)
            .filter((level) => level <= player.tech[branch])
            .map((level) => {
              const { name, detail } = techUnlock(branch, level);
              return `${TECH_TEXT[branch].name} ${LEVEL_TEXT[level]}, ${name}. ${detail}`;
            }),
        ),
        `Los tres niveles de cada rama cuestan ${listText(RULES.techCost.map(String), "y")} azufre.`,
      ],
    },
    {
      icon: "cards",
      title: `${plural(player.hand.length, "carta", "cartas")} en mano`,
      line: `Comprar una le cuesta ${cardPriceText(player.faction)}.`,
      more: [
        USE_TEXT.cards,
        `Tiene además ${plural(player.missions.length, "misión secreta", "misiones secretas")}. Repone hasta ${secretLimit(view, id)} en su cosecha.`,
        "Solo su dueño ve sus cartas y sus misiones secretas.",
      ],
    },
  ];
}

/** Cómo se decide qué anillo gira. */
export const wheelText =
  "Al acabar la ronda gira lo que más almas tenga. Si empatan o nadie pone, gira lo que anuncia la rueda. Las almas que pongas se pierden.";

/** La rueda y cuándo acaba la partida. */
export function wheelNotes(view: GameView): Note[] {
  const { round } = view;
  const wheel = leadingSpin(view);
  const held = isWheelHeld(view);
  return [
    {
      icon: "spin",
      title: held ? `El ${RING_TEXT[wheel.ring]} no gira` : `Gira el ${RING_TEXT[wheel.ring]}`,
      line: held
        ? "Una carta lo tiene anclado."
        : `${capital(spinText(wheel.spin))}, cuando acabe la ronda.`,
      more: [
        turnText,
        `La rueda anuncia un giro en cada ronda. No repite ninguno hasta que han salido todos, salvo que alguien juegue ${CARD_TEXT.clock.name}.`,
      ],
    },
    {
      icon: "dominion",
      title: `Ronda ${round} de ${RULES.maxRounds}`,
      line: "Una ronda acaba cuando han jugado los cuatro.",
      more: [goalText, USE_TEXT.dominion],
    },
  ];
}
