import {
  type BuildingId,
  type CardId,
  type CardKind,
  EFFECTS,
  FACTIONS,
  type FactionId,
  type GameEvent,
  type PublicState,
  type Resource,
  type Ring,
  RULES,
  type Sector,
  type Units,
  type UnitType,
} from "../engine/index.ts";

const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;

export const FACTION_TEXT: Record<FactionId, { name: string; sin: string; passive: string }> = {
  baal: {
    name: "Baal",
    sin: "Ira",
    passive: `Suma +${FACTIONS.baal.attack} al atacar y saquea ${FACTIONS.baal.plunder} alma en cada ataque que gana.`,
  },
  mammon: {
    name: "Mammón",
    sin: "Avaricia",
    passive: `Cosecha ${FACTIONS.mammon.souls} alma y ${FACTIONS.mammon.brimstone} azufre más en cada turno.`,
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

export const UNIT_TEXT: Record<UnitType, { name: string; many: string; note: string }> = {
  imp: { name: "Diablillo", many: "Diablillos", note: "Barato. Es el primero en morir." },
  hound: {
    name: "Cerbero",
    many: "Cerberos",
    note: "Si marcha sin otras tropas, cruza un sector tuyo y llega al siguiente.",
  },
  colossus: { name: "Coloso", many: "Colosos", note: "Mucho daño en poco sitio." },
};

export const BUILDING_TEXT: Record<BuildingId, { name: string; effect: string }> = {
  mine: { name: "Mina", effect: "Duplica las almas o el azufre del sector." },
  bastion: {
    name: "Bastión",
    effect: `Suma +${RULES.bastionDefense} al defender y defiende aunque no haya tropas.`,
  },
  portal: { name: "Portal", effect: "Permite invocar tropas en el sector." },
  altar: {
    name: "Altar",
    effect: `Da ${RULES.altarDominion} Dominio en cada cosecha. Solo en ruinas.`,
  },
};

export const CARD_TEXT: Record<CardId, { name: string; effect: string }> = {
  claws: {
    name: "Garras de hierro",
    effect: `Tus ejércitos con algún Diablillo suman +${EFFECTS.claws}.`,
  },
  fangs: {
    name: "Colmillos de brasa",
    effect: `Tus ejércitos con algún Cerbero suman +${EFFECTS.fangs}.`,
  },
  obsidian: {
    name: "Piel de obsidiana",
    effect: `Cada Coloso tuyo suma +${EFFECTS.obsidianPerColossus}.`,
  },
  wings: { name: "Alas de ceniza", effect: "Tus Diablillos marchan tan lejos como los Cerberos." },
  veins: { name: "Vetas profundas", effect: `Cada Mina tuya da ${EFFECTS.veins} más.` },
  walls: { name: "Murallas de hueso", effect: `Tus Bastiones suman +${EFFECTS.walls} más.` },
  gates: {
    name: "Portales voraces",
    effect: `Cada Cerbero y cada Coloso te cuesta ${EFFECTS.gatesDiscount} alma menos.`,
  },
  blood: {
    name: "Altares sangrientos",
    effect: `Cada Altar tuyo da además ${EFFECTS.bloodSouls} almas.`,
  },
  fury: { name: "Furia", effect: `+${EFFECTS.fury} en esta batalla.` },
  smash: { name: "Golpe brutal", effect: `+${EFFECTS.smash} en esta batalla.` },
  loaded: { name: "Dados cargados", effect: "Tiras dos dados y te quedas el mejor." },
  fodder: { name: "Carne de cañón", effect: "Tu bando no sufre bajas, ganes o pierdas." },
  curse: { name: "Maldición", effect: "El dado rival vale 1." },
  frenzy: { name: "Frenesí", effect: "Tienes una acción más este turno." },
  tithe: { name: "Diezmo", effect: `Cada rival te da ${EFFECTS.tithePerRival} alma, si la tiene.` },
  gear: { name: "Engranaje", effect: "Gira un anillo un paso." },
  vortex: { name: "Vórtice", effect: `Gira un anillo de uno a ${EFFECTS.vortexSteps} pasos.` },
  quake: { name: "Seísmo", effect: "Destruye un edificio." },
  fault: { name: "Falla", effect: "Intercambia dos sectores del mismo anillo, salvo ciudadelas." },
  rift: {
    name: "Grieta",
    effect:
      "Lleva un ejército tuyo entero a cualquier sector de su anillo. Si hay enemigos, ataca.",
  },
};

export const KIND_TEXT: Record<CardKind, string> = {
  upgrade: "Mejora",
  battle: "Combate",
  turn: "Rápida",
  cataclysm: "Cataclismo",
};

export const RING_TEXT: Record<Ring, string> = {
  0: "trono",
  1: "anillo interior",
  2: "anillo medio",
  3: "anillo exterior",
};

export const resourceText = (resource: Resource, count: number) =>
  resource === "souls" ? plural(count, "alma", "almas") : `${count} azufre`;

export function unitsText(units: Units): string {
  const parts = (Object.keys(UNIT_TEXT) as UnitType[])
    .filter((type) => units[type] > 0)
    .map((type) => plural(units[type], UNIT_TEXT[type].name, UNIT_TEXT[type].many));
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
    default:
      return "Sector oculto";
  }
}

export function terrainText(sector: Sector): string {
  switch (sector.terrain) {
    case "throne":
      return `Da ${RULES.throneDominion} Dominio en cada cosecha.`;
    case "citadel":
      return `Da ${resourceText("souls", RULES.citadelSouls)} y ${resourceText("brimstone", RULES.citadelBrimstone)} en cada cosecha. Nadie puede invadirla.`;
    case "souls":
    case "brimstone":
      return `Da ${resourceText(sector.terrain, sector.yield)} en cada cosecha.`;
    case "ruins":
      return `Da ${plural(sector.yield, "carta", "cartas")} en cada cosecha. Admite un Altar.`;
    default:
      return ["", "Guardián de fuerza 3 o 4.", "Guardián de fuerza 1 a 3.", "Sin guardián."][
        sector.ring
      ];
  }
}

export const spinText = (steps: number) =>
  `${plural(Math.abs(steps), "paso", "pasos")} ${steps > 0 ? "a derechas" : "a izquierdas"}`;

/** Una línea de crónica, o `null` si el suceso no se cuenta. */
export function eventText(state: PublicState, event: GameEvent): string | null {
  const who = "player" in event ? playerName(state, event.player) : "";
  const at = (id: number) => {
    const name = sectorName(state, state.sectors[id]);
    return name.startsWith("Ciudadela") || name.startsWith("Ruinas") ? name : name.toLowerCase();
  };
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
    case "march":
      return `${who} mueve ${unitsText(event.units)}.`;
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
      return `${who} invoca ${unitsText(event.units)}.`;
    case "build":
      return `${who} construye: ${BUILDING_TEXT[event.building].name}.`;
    case "card":
      return `${who} juega ${CARD_TEXT[event.card].name}.`;
    case "burn":
      return `${who} quema una carta por ${resourceText(event.gain, RULES.burnGain)}.`;
    case "offering":
      return `${who} hace una ofrenda y roba ${plural(event.cards, "carta", "cartas")}.`;
    case "rotate":
      return `${event.cause === "wheel" ? "La rueda gira" : `${who} gira`} el ${RING_TEXT[event.ring]} ${spinText(event.steps)}.`;
    case "quake":
      return `Cae un edificio: ${BUILDING_TEXT[event.building].name}.`;
    case "fault":
      return "Dos sectores cambian de sitio.";
    case "over":
      return `${playerName(state, event.winner)} gobierna el infierno.`;
    default:
      return null;
  }
}
