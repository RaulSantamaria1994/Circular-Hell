import type { Skill } from "../ai/skill.ts";
import {
  BUILDING_IDS,
  BUILDINGS,
  type BuildingId,
  type CardId,
  CHAMPIONS,
  EFFECTS,
  type Effect,
  FACTIONS,
  type FactionId,
  type GameEvent,
  MISSIONS,
  type MissionId,
  type Player,
  type PublicState,
  REAVER_KILLS,
  type Requirement,
  type Resource,
  type Ring,
  RULES,
  type Sector,
  type TechBranch,
  UNIT_TYPES,
  UNITS,
  type Units,
  type UnitType,
} from "../engine/index.ts";

export const plural = (count: number, one: string, many: string) =>
  `${count} ${count === 1 ? one : many}`;

export const FACTION_TEXT: Record<FactionId, { name: string; sin: string; passive: string }> = {
  baal: {
    name: "Baal",
    sin: "Ira",
    passive: `Suma +${FACTIONS.baal.attack} al atacar y saquea ${FACTIONS.baal.plunder} alma en cada ataque que gana.`,
  },
  mammon: {
    name: "Mammón",
    sin: "Avaricia",
    passive: `Cosecha ${FACTIONS.mammon.brimstone} azufre más en cada turno y cada carta le cuesta ${FACTIONS.mammon.cardDiscount} menos.`,
  },
  belcebu: {
    name: "Belcebú",
    sin: "Gula",
    passive: `Devora a sus caídos: gana ${FACTIONS.belcebu.soulsPerOwnDeath} alma por cada tropa suya que muere.`,
  },
  leviatan: {
    name: "Leviatán",
    sin: "Envidia",
    passive: `Una vez por turno gira gratis un anillo un paso y gana ${FACTIONS.leviatan.twistSouls} alma.`,
  },
};

export const UNIT_TEXT: Record<
  UnitType,
  { name: string; many: string; note: string; elite: string | null }
> = {
  imp: {
    name: "Diablillo",
    many: "Diablillos",
    note: "Barato. Es el primero en morir.",
    elite: `Tus ejércitos con algún Diablillo suman +${EFFECTS.elite}.`,
  },
  hound: {
    name: "Cerbero",
    many: "Cerberos",
    note: "Si marcha sin otras tropas, cruza un sector tuyo y llega al siguiente.",
    elite: `Tus ejércitos con algún Cerbero suman +${EFFECTS.elite}.`,
  },
  wraith: {
    name: "Espectro",
    many: "Espectros",
    note: "Si marcha sin otras tropas, cruza cualquier sector y llega al siguiente. Con Cerberos, solo cruza los tuyos.",
    elite: null,
  },
  reaver: {
    name: "Verdugo",
    many: "Verdugos",
    note: `Si su bando gana la batalla, mata ${REAVER_KILLS} tropa más.`,
    elite: null,
  },
  colossus: {
    name: "Coloso",
    many: "Colosos",
    note: "Mucho daño en poco sitio.",
    elite: `Cada Coloso tuyo suma +${EFFECTS.elite}.`,
  },
  champion: {
    name: "Unidad propia",
    many: "Unidades propias",
    note: "Cada demonio tiene la suya. Solo puedes tener una en el tablero.",
    elite: null,
  },
};

export const CHAMPION_TEXT: Record<FactionId, { name: string; note: string }> = {
  baal: { name: "Moloch", note: `Suma +${CHAMPIONS.baalAttack} más al atacar.` },
  mammon: {
    name: "Becerro de oro",
    note: `Da ${CHAMPIONS.mammonSouls} almas en cada cosecha.`,
  },
  belcebu: {
    name: "Reina de las moscas",
    note: `En cada cosecha cría ${CHAMPIONS.belcebuImps} Diablillo en su sector, si cabe.`,
  },
  leviatan: {
    name: "Hidra",
    note: "Si marcha sola, llega a cualquier sector de su anillo.",
  },
};

/** Nombre y nota de una tropa. La unidad propia los toma de su demonio. */
export const unitText = (type: UnitType, faction: FactionId | null) =>
  type === "champion" && faction ? CHAMPION_TEXT[faction] : UNIT_TEXT[type];

/** Las ramas de tecnología y lo que deja gratis completarlas. */
export const TECH_TEXT: Record<TechBranch, { name: string; free: string }> = {
  war: {
    name: "Guerra",
    free: "Tu primera marcha de cada turno no gasta acción.",
  },
  industry: {
    name: "Industria",
    free: "Construir y mejorar edificios no gasta acción.",
  },
  abyss: {
    name: "Abismo",
    free: "Jugar cartas no gasta acción.",
  },
};

export const SKILL_TEXT: Record<Skill, { name: string; detail: string }> = {
  easy: { name: "Fácil", detail: "Pasa por alto más de la mitad de lo que puede hacer." },
  normal: { name: "Normal", detail: "Pasa por alto casi un tercio de lo que puede hacer." },
  hard: { name: "Difícil", detail: "No pasa nada por alto." },
};

export const LEVEL_TEXT = ["", "I", "II", "III"];

export const needText = ({ branch, level }: Requirement) =>
  branch ? `${TECH_TEXT[branch].name} ${LEVEL_TEXT[level]}` : `cualquier rama ${LEVEL_TEXT[level]}`;

const target = (id: MissionId) => MISSIONS[id].target;
export const MISSION_TEXT: Record<MissionId, { name: string; goal: string }> = {
  lands: { name: "Imperio", goal: `Domina ${target("lands")} sectores.` },
  middle: { name: "Cinturón", goal: `Domina ${target("middle")} sectores del anillo medio.` },
  inner: { name: "Cerco", goal: `Domina ${target("inner")} sectores del anillo interior.` },
  column: {
    name: "Columna infernal",
    goal: "Domina tres sectores en línea, uno de cada anillo.",
  },
  court: { name: "Corte", goal: `Ten ${target("court")} tropas en el Trono.` },
  wells: { name: "Sed de almas", goal: `Domina ${target("wells")} pozos de almas.` },
  veins: { name: "Fiebre amarilla", goal: `Domina ${target("veins")} filones de azufre.` },
  relics: { name: "Reliquias", goal: "Domina unas ruinas, un osario y un cráter." },
  builder: { name: "Arquitecto", goal: `Ten ${target("builder")} edificios.` },
  temples: { name: "Maravillas", goal: `Ten ${target("temples")} edificios especiales distintos.` },
  masters: { name: "Obra maestra", goal: `Ten ${target("masters")} edificios de nivel II.` },
  host: {
    name: "Hueste",
    goal: `Reúne ${target("host")} tropas en un sector que no sea tu ciudadela.`,
  },
  legion: { name: "Legión", goal: `Ten ${target("legion")} tropas en el tablero.` },
  giants: { name: "Gigantes", goal: `Ten ${target("giants")} Colosos en el tablero.` },
  elites: {
    name: "Guardia negra",
    goal: `Ten ${target("elites")} tropas en el tablero entre Espectros, Verdugos y tu unidad propia.`,
  },
  veterans: { name: "Veteranos", goal: `Mejora a nivel II ${target("veterans")} tipos de tropa.` },
  scholar: { name: "Saber prohibido", goal: `Investiga ${target("scholar")} tecnologías.` },
  master: { name: "Maestría", goal: "Completa una rama de tecnología." },
  soulTribute: { name: "Tributo de almas", goal: `Paga ${target("soulTribute")} almas.` },
  fireTribute: { name: "Tributo de fuego", goal: `Paga ${target("fireTribute")} azufre.` },
  rampart: { name: "Muralla", goal: `Ten ${target("rampart")} Bastiones.` },
  siege: { name: "Asedio", goal: "Ten tropas junto a sectores de los tres rivales." },
  conqueror: {
    name: "Conquistador",
    goal: `Gana ${target("conqueror")} ataques a otros demonios en un turno.`,
  },
  heart: {
    name: "Al corazón",
    goal: "Gana un ataque a otro demonio en el anillo interior o en el Trono.",
  },
  rebel: { name: "Rebelión", goal: "Gana un ataque a un demonio con más Dominio que tú." },
  slaughter: { name: "Matanza", goal: `Mata ${target("slaughter")} tropas rivales en un turno.` },
  raid: { name: "Saqueo", goal: "Arrebata a otro demonio un sector con edificio." },
  spree: { name: "Avalancha", goal: `Conquista ${target("spree")} sectores en un turno.` },
  hunter: {
    name: "Cazador",
    goal: `Vence a un guardián de fuerza ${RULES.strongGuardian} o más.`,
  },
  chaos: { name: "Caos", goal: `Juega ${target("chaos")} cartas en un turno.` },
  whirl: { name: "Vértigo", goal: `Gira anillos ${target("whirl")} pasos en un turno.` },
  holdout: {
    name: "Resistencia",
    goal: "Rechaza un ataque de otro demonio desde tu turno anterior.",
  },
};

/** Nombre, dónde se levanta y lo que hace en cada nivel. */
export const BUILDING_TEXT: Record<
  BuildingId,
  { name: string; place: string; effects: [string, string] }
> = {
  mine: {
    name: "Mina",
    place: "Pozo de almas o filón de azufre",
    effects: [
      `El sector da ${RULES.mineYield} más en cada cosecha.`,
      `El sector da ${RULES.mineYield * 2} más en cada cosecha.`,
    ],
  },
  bastion: {
    name: "Bastión",
    place: "Cualquiera",
    effects: [
      `Suma +${RULES.bastionDefense[1]} al defender y defiende aunque no haya tropas. Tus ejércitos en sectores vecinos defienden con +${RULES.bastionReach[1]}.`,
      `Suma +${RULES.bastionDefense[2]} al defender, y tus ejércitos en sectores vecinos, +${RULES.bastionReach[2]}.`,
    ],
  },
  portal: {
    name: "Portal",
    place: "Cualquiera",
    effects: [
      "Permite invocar tropas en el sector.",
      `Las tropas que invocas en él cuestan ${RULES.portalDiscount} alma menos, salvo los Diablillos.`,
    ],
  },
  altar: {
    name: "Altar",
    place: "Ruinas",
    effects: [
      `Tienes ${plural(RULES.altarMissions, "misión secreta", "misiones secretas")} más.`,
      `Tienes ${RULES.altarMissions * 2} misiones secretas más.`,
    ],
  },
  arena: {
    name: "Coliseo",
    place: "Osario",
    effects: [
      `Robas ${plural(RULES.arenaCards, "carta", "cartas")} cada vez que vences a otro demonio, al atacar o al defender.`,
      `Robas ${RULES.arenaCards * 2} cartas.`,
    ],
  },
  forge: {
    name: "Forja",
    place: "Cráter",
    effects: ["Todos tus ejércitos suman +1.", "Todos tus ejércitos suman +2."],
  },
  pandemonium: {
    name: "Pandemónium",
    place: "Trono",
    effects: [
      `Empiezas tu turno con ${plural(RULES.pandemoniumActions, "acción", "acciones")} más.`,
      `Además, puedes cumplir ${RULES.claimsPerTurn[2]} misiones por turno.`,
    ],
  },
};

/** Lo que abre un nivel de tecnología. */
export function techUnlock(branch: TechBranch, level: 1 | 2 | 3, faction: FactionId | null) {
  const opens = (need: Requirement | null) =>
    need?.level === level && (need.branch === null || need.branch === branch);
  const unit = UNIT_TYPES.find((type) => opens(UNITS[type].tech));
  if (unit) {
    const { name, note } = unitText(unit, faction);
    const { damage, cost } = UNITS[unit];
    const extra = level === 3 ? ` ${TECH_TEXT[branch].free}` : "";
    const detail = `Tropa de daño ${damage}, ${resourceText("souls", cost)}. ${note}${extra}`;
    return { name, detail };
  }
  const building = BUILDING_IDS.find((id) => opens(BUILDINGS[id].tech)) as BuildingId;
  const { name, place, effects } = BUILDING_TEXT[building];
  return { name, detail: `Edificio. Terreno: ${place.toLowerCase()}. ${effects[0]}` };
}

export const CARD_TEXT: Record<CardId, { name: string; effect: string }> = {
  gear: { name: "Engranaje", effect: "Gira un anillo un paso." },
  vortex: { name: "Vórtice", effect: `Gira un anillo de uno a ${EFFECTS.vortexSteps} pasos.` },
  surge: {
    name: "Inercia",
    effect: `Gira un anillo un paso y ganas ${plural(EFFECTS.surgeActions, "acción", "acciones")}.`,
  },
  quake: { name: "Seísmo", effect: "Un edificio pierde un nivel. Si era de nivel I, cae." },
  fault: { name: "Falla", effect: "Intercambia dos sectores del mismo anillo, salvo ciudadelas." },
  rift: {
    name: "Grieta",
    effect:
      "Lleva un ejército tuyo entero a cualquier sector de su anillo. Si hay enemigos, ataca.",
  },
  clock: {
    name: "Rueda trucada",
    effect: `Eliges qué giro anuncia ahora la rueda y robas ${plural(EFFECTS.clockCards, "carta", "cartas")}. Puede ser un giro que ya haya salido.`,
  },
  maelstrom: {
    name: "Torbellino",
    effect:
      "Giran los tres anillos un paso. Eliges hacia dónde van el interior y el exterior; el medio va al contrario.",
  },
  eruption: {
    name: "Erupción",
    effect: `Un pozo o un filón tuyo produce ${EFFECTS.eruption} más toda la partida.`,
  },
  defile: {
    name: "Profanación",
    effect:
      "Un sector tuyo sin edificio se convierte en ruinas. No vale en el Trono, en la ciudadela ni en otras ruinas.",
  },
  awaken: {
    name: "Despertar",
    effect: `Un sector sin tropas ni edificio pierde a su dueño y recibe un guardián de fuerza ${RULES.awakenedGuardian}. Tiene que estar descubierto y sin guardián, y no vale en el Trono ni en ciudadelas.`,
  },
  chain: { name: "Cadena", effect: "Dos sectores vecinos dejan de serlo hasta tu próximo turno." },
  bridge: {
    name: "Puente",
    effect: "Dos sectores del mismo anillo son vecinos hasta tu próximo turno.",
  },
  anchor: {
    name: "Ancla",
    effect: "Un anillo no gira hasta tu próximo turno, ni con la rueda ni con cartas.",
  },
  edict: { name: "Edicto", effect: "Retiras una misión pública y sale otra en su lugar." },
  eclipse: {
    name: "Eclipse",
    effect: "Los pozos de un anillo no dan almas a tus rivales hasta tu próximo turno.",
  },
  truce: {
    name: "Tregua",
    effect:
      "Hasta tu próximo turno, en un sector solo puede entrar su dueño. No vale en ciudadelas.",
  },
  exchange: {
    name: "Permuta",
    effect:
      "Un sector del anillo medio y uno del exterior cambian de sitio. Tienen que estar descubiertos, y las ciudadelas no se mueven.",
  },
};

/** Lo que dura una carta: o se nota y acaba, o sigue hasta el próximo turno de quien la jugó. */
const LASTING: CardId[] = ["chain", "bridge", "anchor", "eclipse", "truce"];
export const cardKind = (card: CardId) => (LASTING.includes(card) ? "lasting" : "instant");
export const KIND_TEXT = { instant: "Al momento", lasting: "Hasta tu próximo turno" };

/** Qué hay que tocar en el tablero para apuntar una carta. */
export const AIM_TEXT: Partial<Record<CardId, [string, string?]>> = {
  quake: ["Toca el edificio que pierde un nivel."],
  eruption: ["Toca un pozo o un filón tuyo."],
  defile: ["Toca el sector tuyo que se convierte en ruinas."],
  awaken: ["Toca el sector donde despierta el guardián."],
  fault: ["Toca el primer sector.", "Toca el sector con el que cambia de sitio."],
  rift: ["Toca el ejército que viaja.", "Toca su destino en el mismo anillo."],
  chain: ["Toca el primer sector.", "Toca el vecino del que lo separas."],
  bridge: ["Toca el primer sector.", "Toca el sector de su anillo con el que lo unes."],
  truce: ["Toca el sector que proteges."],
  exchange: [
    "Toca el primer sector.",
    "Toca el sector del otro anillo con el que cambia de sitio.",
  ],
  anchor: ["Elige el anillo que no girará."],
  eclipse: ["Elige el anillo cuyos pozos no darán almas."],
  edict: ["Elige la misión pública que se va."],
};

export const RING_TEXT: Record<Ring, string> = {
  0: "trono",
  1: "anillo interior",
  2: "anillo medio",
  3: "anillo exterior",
};

export const resourceText = (resource: Resource, count: number) =>
  resource === "souls" ? plural(count, "alma", "almas") : `${count} azufre`;

export function unitsText(units: Units, faction: FactionId | null): string {
  const parts = (Object.keys(UNIT_TEXT) as UnitType[])
    .filter((type) => units[type] > 0)
    .map((type) => {
      const { name } = unitText(type, faction);
      return plural(units[type], name, UNIT_TEXT[type].many);
    });
  return parts.length > 1 ? `${parts.slice(0, -1).join(", ")} y ${parts.at(-1)}` : (parts[0] ?? "");
}

export const playerName = (state: Pick<PublicState, "players">, id: number | null) =>
  id === null ? "el guardián" : FACTION_TEXT[state.players[id].faction].name;

/** El nombre precedido de «a», con su contracción. */
export const toPlayer = (state: Pick<PublicState, "players">, id: number | null) =>
  id === null ? "al guardián" : `a ${playerName(state, id)}`;

const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

export function sectorName(state: Pick<PublicState, "players">, sector: Sector): string {
  switch (sector.terrain) {
    case "throne":
      return "Trono";
    case "citadel":
      return `Ciudadela de ${playerName(state, sector.home)}`;
    case "souls":
      return "Pozo de almas";
    case "brimstone":
      return "Filón de azufre";
    case "ruins":
      return "Ruinas";
    case "bones":
      return "Osario";
    case "crater":
      return "Cráter";
    default:
      return "Sector oculto";
  }
}

export function terrainText(sector: Sector): string {
  switch (sector.terrain) {
    case "throne":
      return `Da ${RULES.throneDominion} Dominio en cada cosecha. Admite el Pandemónium.`;
    case "citadel":
      return `Da ${resourceText("souls", RULES.citadelSouls)} y ${resourceText("brimstone", RULES.citadelBrimstone)} en cada cosecha. Nadie puede invadirla.`;
    case "souls":
    case "brimstone":
      return `Da ${resourceText(sector.terrain, sector.yield)} en cada cosecha.`;
    case "ruins":
      return `Da ${plural(sector.yield, "carta", "cartas")} en cada cosecha. Admite un Altar.`;
    case "bones":
      return `Da ${resourceText("souls", sector.yield)} en cada cosecha. Admite un Coliseo.`;
    case "crater":
      return `Da ${resourceText("brimstone", sector.yield)} en cada cosecha. Admite una Forja.`;
    default:
      return ["", "Guardián de fuerza 3 o 4.", "Guardián de fuerza 1 a 3.", "Sin guardián."][
        sector.ring
      ];
  }
}

export const spinText = (steps: number) =>
  `${plural(Math.abs(steps), "paso", "pasos")} ${steps > 0 ? "a derechas" : "a izquierdas"}`;

/** Daño de una tropa de un jugador, con su mejora si suma por cada una. */
export const damageText = (type: UnitType, player: Player | null) =>
  UNITS[type].damage + (type === "colossus" && player?.elite.includes(type) ? EFFECTS.elite : 0);

/** El nombre de un sector dentro de una frase. */
function placeText(state: Pick<PublicState, "players" | "sectors">, id: number): string {
  const name = sectorName(state, state.sectors[id]);
  return name.startsWith("Ciudadela") ? name : name.toLowerCase();
}

function effectEvent(state: PublicState, effect: Effect): string {
  switch (effect.card) {
    case "chain":
    case "bridge": {
      const [one, other] = effect.sectors.map((id) => placeText(state, id));
      return `${effect.card === "chain" ? "Dejan de ser vecinos" : "Pasan a ser vecinos"}: ${one} y ${other}.`;
    }
    case "anchor":
      return `El ${RING_TEXT[effect.ring]} queda anclado.`;
    case "eclipse":
      return `Los pozos del ${RING_TEXT[effect.ring]} dejan de dar almas.`;
    case "truce":
      return `Tregua: ${placeText(state, effect.sector)}.`;
  }
}

function effectOn(state: PublicState, sector: Sector, effect: Effect): string | null {
  switch (effect.card) {
    case "chain":
    case "bridge": {
      if (!effect.sectors.includes(sector.id)) return null;
      const other = effect.sectors[effect.sectors[0] === sector.id ? 1 : 0];
      const link = effect.card === "chain" ? "no es vecino de" : "es vecino de";
      return `${link} ${placeText(state, other)}`;
    }
    case "anchor":
      return effect.ring === sector.ring ? "su anillo no gira" : null;
    case "eclipse":
      return effect.ring === sector.ring && sector.terrain === "souls" ? "no da almas" : null;
    case "truce":
      return effect.sector === sector.id ? "solo entra su dueño" : null;
  }
}

/** Lo que las cartas en curso le hacen a un sector, y hasta cuándo. */
export function effectsOn(state: PublicState, sector: Sector): string[] {
  const lines: string[] = [];
  for (const effect of state.effects) {
    const what = effectOn(state, sector, effect);
    const whose = playerName(state, effect.player);
    if (what)
      lines.push(`${CARD_TEXT[effect.card].name}: ${what} hasta el próximo turno de ${whose}.`);
  }
  return lines;
}

/** Una línea de crónica, o `null` si el suceso no se cuenta. */
export function eventText(state: PublicState, event: GameEvent): string | null {
  const who = "player" in event ? playerName(state, event.player) : "";
  const troops = (units: Units, player: number) => unitsText(units, state.players[player].faction);
  const at = (id: number) => placeText(state, id);
  switch (event.type) {
    case "turn":
      return `Ronda ${event.round}. Turno de ${who}.`;
    case "harvest": {
      const parts = [
        resourceText("souls", event.souls),
        resourceText("brimstone", event.brimstone),
      ];
      if (event.dominion > 0) parts.push(`${event.dominion} Dominio`);
      return `${who} cosecha ${parts.join(", ")}.`;
    }
    case "undo":
      return `${who} deshace su última acción.`;
    case "march":
      return `${who} mueve ${troops(event.units, event.player)}.`;
    case "capture":
      return event.previous === null
        ? `${who} conquista: ${at(event.sector)}.`
        : `${who} arrebata a ${playerName(state, event.previous)}: ${at(event.sector)}.`;
    case "battle": {
      const { attack, defense, attackerWins } = event;
      const [winner, loser] = attackerWins ? [attack, defense] : [defense, attack];
      return `${capital(playerName(state, winner.player))} vence ${toPlayer(state, loser.player)} por ${winner.total} a ${loser.total}.`;
    }
    case "recruit":
      return `${who} invoca ${troops(event.units, event.player)}.`;
    case "build":
      return event.level > 1
        ? `${who} mejora a nivel II: ${BUILDING_TEXT[event.building].name}.`
        : `${who} construye: ${BUILDING_TEXT[event.building].name}.`;
    case "train":
      return `${who} mejora a nivel II sus ${UNIT_TEXT[event.unit].many}.`;
    case "research":
      return `${who} investiga ${TECH_TEXT[event.branch].name} ${LEVEL_TEXT[event.level]}.`;
    case "claim":
      return `${who} cumple ${MISSION_TEXT[event.mission].name} y gana ${event.dominion} Dominio.`;
    case "swap":
      return `${who} cambia una misión secreta.`;
    case "expire":
      return `Nadie ha cumplido misiones públicas: se va ${MISSION_TEXT[event.mission].name}.`;
    case "wheel":
      return `${who} truca la rueda: girará el ${RING_TEXT[event.ring]}, ${spinText(event.spin)}.`;
    case "eruption":
      return `${who} aumenta lo que da: ${at(event.sector)}.`;
    case "defile":
      return `${who} convierte un sector en ruinas.`;
    case "awaken":
      return event.previous === null
        ? `Despierta un guardián: ${at(event.sector)}.`
        : `Un guardián arrebata a ${playerName(state, event.previous)}: ${at(event.sector)}.`;
    case "card":
      return `${who} juega ${CARD_TEXT[event.card].name}.`;
    case "buy":
      return `${who} compra una carta.`;
    case "effect":
      return effectEvent(state, event.effect);
    case "edict":
      return `Se va la misión ${MISSION_TEXT[event.mission].name} y sale otra.`;
    case "held":
      return `La rueda no mueve el ${RING_TEXT[event.ring]}: está anclado.`;
    case "rotate":
      return `${event.cause === "wheel" ? "La rueda gira" : `${who} gira`} el ${RING_TEXT[event.ring]} ${spinText(event.steps)}.`;
    case "quake":
      return event.level > 0
        ? `Un edificio baja a nivel I: ${BUILDING_TEXT[event.building].name}.`
        : `Cae un edificio: ${BUILDING_TEXT[event.building].name}.`;
    case "fault":
      return "Dos sectores cambian de sitio.";
    case "exchange":
      return "Dos sectores cambian de anillo.";
    case "over":
      return `${playerName(state, event.winner)} gobierna el infierno.`;
    default:
      return null;
  }
}

export const LOST_TEXT = "Sin conexión. Volviendo a entrar.";

/** Las pestañas que se ven sin ningún sector elegido. */
export const TAB_TEXT = { missions: "Misiones", hand: "Cartas", research: "Tecnología" };
export type Tab = keyof typeof TAB_TEXT;
