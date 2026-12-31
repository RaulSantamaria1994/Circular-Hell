import type { Skill } from "../ai/skill.ts";
import {
  type BuildingId,
  type CardId,
  cardPrice,
  countUnits,
  EFFECTS,
  type Effect,
  FACTIONS,
  type FactionId,
  type GameEvent,
  isEclipsed,
  MISSIONS,
  type MissionId,
  type Origins,
  POWERS,
  type PowerId,
  type PublicState,
  type Resource,
  type Ring,
  RULES,
  type Sector,
  SINS,
  type SinId,
  type Units,
  type UnitType,
} from "../engine/index.ts";

export const plural = (count: number, one: string, many: string) =>
  `${count} ${count === 1 ? one : many}`;

export const resourceText = (resource: Resource, count: number) =>
  resource === "souls" ? plural(count, "alma", "almas") : `${count} azufre`;
/** Lo que le cuesta una carta a este demonio. */
export const cardPriceText = (faction: FactionId) => {
  const price = cardPrice(faction);
  return (["souls", "brimstone"] as const)
    .filter((resource) => price[resource] > 0)
    .map((resource) => resourceText(resource, price[resource]))
    .join(" y ");
};

export const FACTION_TEXT: Record<FactionId, { name: string; passive: string }> = {
  baal: {
    name: "Baal",
    passive: `Saquea ${resourceText("souls", FACTIONS.baal.plunder)} en cada ataque que gana.`,
  },
  mammon: {
    name: "Mammón",
    passive: `Cosecha ${FACTIONS.mammon.brimstone} azufre más en cada turno y cada carta le cuesta ${FACTIONS.mammon.cardDiscount} azufre menos.`,
  },
  belcebu: {
    name: "Belcebú",
    passive: `Devora a sus caídos: gana ${FACTIONS.belcebu.soulsPerOwnDeath} alma por cada tropa suya que muere, hasta ${FACTIONS.belcebu.soulsPerBattle} por batalla.`,
  },
  leviatan: {
    name: "Leviatán",
    passive: `Una vez por turno gira gratis un anillo un paso y gana ${FACTIONS.leviatan.twistSouls} alma.`,
  },
};

const { pride, greed, lust } = SINS;
export const SIN_TEXT: Record<SinId, { name: string; effect: string }> = {
  pride: {
    name: "Soberbia",
    effect: `Puedes cumplir ${plural(pride.claims ?? 0, "misión", "misiones")} más.`,
  },
  greed: { name: "Avaricia", effect: `Ganas ${resourceText("brimstone", greed.brimstone ?? 0)}.` },
  lust: { name: "Lujuria", effect: `Robas ${plural(lust.cards ?? 0, "carta", "cartas")}.` },
  envy: { name: "Envidia", effect: "Compras un poder sin gastar acción." },
  gluttony: { name: "Gula", effect: "Invocas una vez sin gastar acción." },
  wrath: { name: "Ira", effect: "Marchas una vez sin gastar acción." },
  sloth: { name: "Pereza", effect: "Construyes o mejoras una vez sin gastar acción." },
};

/** `die` es el color de su dado. */
export const UNIT_TEXT: Record<
  UnitType,
  { name: string; many: string; die: string; note: string }
> = {
  imp: {
    name: "Diablillo",
    many: "Diablillos",
    die: "blanco",
    note: "Ataca poco, pero apoya y defiende mucho.",
  },
  colossus: {
    name: "Coloso",
    many: "Colosos",
    die: "negro",
    note: "Ataca y defiende.",
  },
  hound: {
    name: "Cerbero",
    many: "Cerberos",
    die: "rojo",
    note: "Ataca y apoya. Si marcha sin otras tropas, cruza un sector de su dueño y llega al siguiente.",
  },
};

const better = (type: UnitType) => ({
  name: `${UNIT_TEXT[type].many} mejores`,
  effect: `Uno de los tres fallos del dado ${UNIT_TEXT[type].die} pasa a ser un ataque.`,
});
const { tithe, vein, oracle, whispers, fury, hide, reaper } = POWERS;
/** Habla de quien lo lee: los de un rival se enseñan junto a su nombre. */
export const POWER_TEXT: Record<PowerId, { name: string; effect: string }> = {
  imps: better("imp"),
  colossi: better("colossus"),
  hounds: better("hound"),
  haste: { name: "Marcha forzada", effect: "La primera marcha de cada turno no gasta acción." },
  levy: {
    name: "Leva infernal",
    effect: "La primera vez que se invoca en cada turno no gasta acción.",
  },
  works: {
    name: "Obra sin descanso",
    effect: "Construir y mejorar edificios no gasta acción.",
  },
  spells: { name: "Conjuro libre", effect: "Jugar cartas no gasta acción." },
  tithe: {
    name: "Diezmo",
    effect: `Cada cosecha da ${resourceText("souls", tithe.souls ?? 0)} más.`,
  },
  vein: {
    name: "Veta eterna",
    effect: `Cada cosecha da ${resourceText("souls", vein.souls ?? 0)} y ${resourceText("brimstone", vein.brimstone ?? 0)} más.`,
  },
  oracle: {
    name: "Oráculo",
    effect: `Cada cosecha da ${plural(oracle.cards ?? 0, "carta", "cartas")} y ${resourceText("souls", oracle.souls ?? 0)} más.`,
  },
  whispers: {
    name: "Susurros",
    effect: `Permite tener ${plural(whispers.missions ?? 0, "misión secreta", "misiones secretas")} más, y la da ya.`,
  },
  fury: {
    name: "Furia",
    effect: `En cada ronda de batalla se vuelve a tirar ${plural(fury.rerolls ?? 0, "dado", "dados")} que haya fallado.`,
  },
  hide: {
    name: "Piel de piedra",
    effect: `En la primera ronda, las tropas que defienden tienen ${plural(hide.walls ?? 0, "escudo", "escudos")} más.`,
  },
  reaper: {
    name: "Segador",
    effect: `Da ${resourceText("souls", reaper.reap ?? 0)} por cada tropa rival que muere en una batalla propia.`,
  },
  wings: {
    name: "Alas negras",
    effect:
      "En la primera marcha de cada turno, las tropas pueden cruzar un sector propio o sin dueño.",
  },
  gates: { name: "Puertas abiertas", effect: "Permite invocar en cualquier sector propio." },
};

export const SKILL_TEXT: Record<Skill, { name: string; detail: string }> = {
  easy: { name: "Fácil", detail: "Pasa por alto más de la mitad de lo que puede hacer." },
  normal: { name: "Normal", detail: "Pasa por alto casi un tercio de lo que puede hacer." },
  hard: { name: "Difícil", detail: "No pasa nada por alto." },
};

export const LEVEL_TEXT = ["", "I", "II"];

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
  pack: { name: "Guardia negra", goal: `Ten ${target("pack")} Cerberos en el tablero.` },
  pact: { name: "Pacto", goal: `Ten ${target("pact")} poderes.` },
  scholar: { name: "Saber prohibido", goal: `Ten ${target("scholar")} poderes.` },
  master: { name: "Supremacía", goal: `Ten ${target("master")} poderes más que otro demonio.` },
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

/** Nombre, dónde se levanta y lo que hace en cada nivel. Cada texto se lee solo, y habla de su dueño: puede ser un rival. */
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
      `Da ${plural(RULES.bastionDefense, "escudo", "escudos")} en cada ronda a quien defiende el sector. Sin tropas, lucha solo, como un guardián de fuerza ${RULES.bastionGuards}.`,
      `Da ${RULES.bastionDefense * 2} escudos en cada ronda a quien defiende el sector. Sin tropas, lucha solo, como un guardián de fuerza ${RULES.bastionGuards * 2}.`,
    ],
  },
  portal: {
    name: "Portal",
    place: "Cualquiera",
    effects: [
      "Permite invocar tropas en el sector.",
      `Permite invocar tropas en el sector, y cada una cuesta ${resourceText("souls", RULES.portalDiscount)} menos.`,
    ],
  },
  altar: {
    name: "Altar",
    place: "Ruinas",
    effects: [
      `Su dueño tiene ${plural(RULES.altarMissions, "misión secreta", "misiones secretas")} más.`,
      `Su dueño tiene ${RULES.altarMissions * 2} misiones secretas más.`,
    ],
  },
  arena: {
    name: "Coliseo",
    place: "Osario",
    effects: [
      `Su dueño roba ${plural(RULES.arenaCards, "carta", "cartas")} cada vez que vence a otro demonio, al atacar o al defender.`,
      `Su dueño roba ${RULES.arenaCards * 2} cartas cada vez que vence a otro demonio, al atacar o al defender.`,
    ],
  },
  forge: {
    name: "Forja",
    place: "Cráter",
    effects: [
      "En cada ronda de batalla, su dueño vuelve a tirar un dado que haya fallado.",
      "En cada ronda de batalla, su dueño vuelve a tirar dos dados que hayan fallado.",
    ],
  },
  pandemonium: {
    name: "Pandemónium",
    place: "Trono",
    effects: [
      `Su dueño empieza el turno con ${plural(RULES.pandemoniumActions, "acción", "acciones")} más.`,
      `Su dueño empieza el turno con ${plural(RULES.pandemoniumActions, "acción", "acciones")} más y puede cumplir ${RULES.claimsPerTurn[2]} misiones por turno.`,
    ],
  },
};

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

export const listText = (parts: string[], last: "y" | "o") =>
  parts.length > 1 ? `${parts.slice(0, -1).join(", ")} ${last} ${parts.at(-1)}` : (parts[0] ?? "");

export function unitsText(units: Units): string {
  const parts = (Object.keys(UNIT_TEXT) as UnitType[])
    .filter((type) => units[type] > 0)
    .map((type) => plural(units[type], UNIT_TEXT[type].name, UNIT_TEXT[type].many));
  return listText(parts, "y");
}

export const playerName = (state: Pick<PublicState, "players">, id: number | null) =>
  id === null ? "el guardián" : FACTION_TEXT[state.players[id].faction].name;

/** El nombre precedido de «a», con su contracción. */
export const toPlayer = (state: Pick<PublicState, "players">, id: number | null) =>
  id === null ? "al guardián" : `a ${playerName(state, id)}`;

export const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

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

export const sideText = (steps: number) => (steps > 0 ? "a derechas" : "a izquierdas");
export const spinText = (steps: number) =>
  `${plural(Math.abs(steps), "paso", "pasos")} ${sideText(steps)}`;

/** El nombre de un sector dentro de una frase. */
export function placeText(state: Pick<PublicState, "players" | "sectors">, id: number): string {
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
      return isEclipsed({ effects: [effect] }, sector) ? "no da almas" : null;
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
    case "pick": {
      const extra = event.souls > 0 ? ` y gana ${resourceText("souls", event.souls)}` : "";
      return `${who} elige ${SIN_TEXT[event.sin].name}${extra}.`;
    }
    case "sin": {
      const { name } = SIN_TEXT[event.sin];
      return event.from === null
        ? `Hace efecto el pecado de ${who}: ${name}.`
        : `${who} usa ${name} y paga ${resourceText("souls", RULES.sinPrice)} ${toPlayer(state, event.from)}.`;
    }
    case "undo":
      return `${who} deshace su última acción.`;
    case "march":
      return `${who} mueve ${unitsText(event.units)}.`;
    case "capture":
      return event.previous === null
        ? `${who} conquista: ${at(event.sector)}.`
        : `${who} arrebata a ${playerName(state, event.previous)}: ${at(event.sector)}.`;
    case "battle": {
      const { attack, defense, attackerWins } = event;
      const [one, other] = attackerWins ? [attack, defense] : [defense, attack];
      const lost = countUnits(attack.losses) + (event.guards > 0 ? 0 : countUnits(defense.losses));
      return `${capital(playerName(state, one.player))} ${attackerWins ? "vence" : "resiste"} ${toPlayer(state, other.player)}. ${lost > 0 ? `${lost > 1 ? "Mueren" : "Muere"} ${plural(lost, "tropa", "tropas")}` : "No muere nadie"}.`;
    }
    case "recruit":
      return `${who} invoca ${unitsText(event.units)}.`;
    case "build":
      return event.level > 1
        ? `${who} mejora a nivel II: ${BUILDING_TEXT[event.building].name}.`
        : `${who} construye: ${BUILDING_TEXT[event.building].name}.`;
    case "power":
      return `${who} se queda el poder ${POWER_TEXT[event.power].name}.`;
    case "claim":
      return `${who} cumple ${MISSION_TEXT[event.mission].name} y gana ${event.dominion} Dominio.`;
    case "swap":
      return `${who} cambia una misión secreta.`;
    case "expire":
      return `Nadie ha cumplido misiones públicas: se va ${MISSION_TEXT[event.mission].name}.`;
    case "wheel":
      return `${who} truca la rueda: ahora anuncia el ${RING_TEXT[event.ring]}, ${sideText(event.spin)}.`;
    case "bid":
      return `${who} pone ${resourceText("souls", event.souls)} para que gire el ${RING_TEXT[event.ring]}, ${sideText(event.spin)}.`;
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

/** De dónde sale el Dominio, en el final de la partida. */
export const ORIGIN_TEXT = {
  public: "Públicas",
  secret: "Secretas",
  throne: "Trono",
} as const satisfies Record<keyof Origins, string>;

export const LOST_TEXT = "Sin conexión. Volviendo a entrar.";

/** Las pestañas que se ven sin ningún sector elegido. */
export const TAB_TEXT = { missions: "Misiones", hand: "Cartas", powers: "Poderes" };
export type Tab = keyof typeof TAB_TEXT;
