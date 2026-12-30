// Nombres y textos de las tácticas y los dados.
import {
  countUnits,
  type Face,
  RULES,
  type Sector,
  type Stance,
  TACTICS,
  type TacticId,
  type TacticVersion,
  UNIT_TYPES,
  type Units,
  type UnitType,
  type VersionId,
  versionOf,
} from "../engine/index.ts";
import { plural, UNIT_TEXT, unitsText } from "./text.ts";

export const STANCE_TEXT: Record<Stance, string> = {
  offense: "Ofensiva",
  defense: "Defensiva",
  maneuver: "Maniobra",
};
export const BEATS_TEXT =
  "Ofensiva vence a Maniobra, Maniobra a Defensiva y Defensiva a Ofensiva. La vencida no hace efecto.";

export const TACTIC_TEXT: Record<TacticId, string> = {
  barrage: "Fuego concentrado",
  volley: "Volea disuasoria",
  screen: "Volea de apoyo",
  distance: "Mantener la distancia",
  lure: "Señuelo",
  clash: "Choque frontal",
  hammer: "Choque combinado",
  line: "Mantener la línea",
  ranks: "Cerrar filas",
  column: "Marcha ordenada",
  charge: "Asalto directo",
  strike: "Asalto relámpago",
  escort: "Caballería de escolta",
  speed: "Aprovechar la velocidad",
  dodge: "Rodeo",
};

const REROLL =
  "Vuelves a tirar los dados con cuerno, salvo los que dan cuerno y escudo a la vez, si el rival no te vence.";
/** Salvo las que repiten apoyos, todas piden superioridad. */
export const VERSION_TEXT: Record<VersionId, { name: string; effect: string }> = {
  advance: { name: "Avance seguro", effect: REROLL },
  salvo: { name: "Descarga coordinada", effect: REROLL },
  bait: { name: "Cebo y acribillar", effect: REROLL },
  detour: { name: "Desviación calculada", effect: REROLL },
  withdraw: { name: "Cubrir la retirada", effect: REROLL },
  fallback: { name: "Retirada ordenada", effect: REROLL },
  curtain: { name: "Cortina de flechas", effect: "+1 escudo por cada Diablillo tuyo." },
  cover: {
    name: "Fuego de cobertura",
    effect: "+1 escudo por cada dos Diablillos, redondeando hacia arriba.",
  },
  together: { name: "Defensa solidaria", effect: "Matar a cada tropa tuya cuesta dos ataques." },
  guerrilla: { name: "Guerrilla", effect: "El rival pierde sus dos mejores dados." },
  harass: { name: "Hostigamiento", effect: "El rival pierde su mejor dado." },
  feint: { name: "Falsa retirada", effect: "Le quitas al rival su mejor dado y lo sumas tú." },
  unstoppable: {
    name: "Marcha imparable",
    effect: "Tus tridentes cuentan también como escudos, y tus escudos, como tridentes.",
  },
  armored: { name: "Embate acorazado", effect: "Tus escudos cuentan también como tridentes." },
  anvil: {
    name: "Martillo y yunque",
    effect: "Se duplican los tridentes de tus Colosos o de tus Cerberos, los que más sumen.",
  },
  pikes: { name: "Muro de picas", effect: "Sumas a los tuyos los tridentes del rival." },
  shields: { name: "Muro de escudos", effect: "Matar a cada Coloso tuyo cuesta dos ataques." },
  stampede: { name: "Carga arrolladora", effect: "+1 tridente por cada Cerbero tuyo." },
  spearhead: { name: "Punta de lanza", effect: "+1 tridente." },
  first: {
    name: "Primer golpe",
    effect: "Las tropas que matan tus Cerberos caen antes de usar su dado.",
  },
  pincer: {
    name: "Maniobra de pinza",
    effect:
      "Tus cuernos cuentan como tridentes, y golpeas primero a la tropa rival más escasa, donde no valen escudos.",
  },
  flank: {
    name: "Flanqueo veloz",
    effect: "Golpeas primero a la tropa rival más escasa, donde no valen escudos.",
  },
};

/** La versión de una táctica que juegan estas tropas. */
export function versionText(tactic: TacticId, units: Units): { name: string; effect: string } {
  const version = versionOf(tactic, units);
  return version
    ? VERSION_TEXT[version.id]
    : { name: improvised(tactic), effect: "Sin las tropas que pide, no hace efecto." };
}
export const improvised = (tactic: TacticId) =>
  `${STANCE_TEXT[TACTICS[tactic].stance]} improvisada`;

/** Las tropas que pide una versión. */
export const needsText = ({ needs }: TacticVersion) =>
  UNIT_TYPES.filter((type) => needs[type])
    .map((type) => plural(needs[type] ?? 0, UNIT_TEXT[type].name, UNIT_TEXT[type].many))
    .join(" y ");

/** En qué orden mueren las tropas del rival. */
export const orderText = (tactic: TacticId, units: Units) =>
  killsText(versionOf(tactic, units)?.order ?? TACTICS[tactic].order);
export function killsText(order: UnitType[]): string {
  const [first, ...rest] = [...new Set<UnitType>(order)];
  const twice = order.filter((type) => type === first).length > 1;
  const name = twice ? `dos ${UNIT_TEXT[first].many}` : UNIT_TEXT[first].name;
  return `Mata por orden: ${[name, ...rest.map((type) => UNIT_TEXT[type].name)].join(", ")}.`;
}

export const FACE_TEXT: Record<Face, string> = {
  miss: "fallo",
  attack: "ataque",
  guard: "defensa",
  support: "apoyo",
  both: "apoyo y defensa",
  either: "apoyo o defensa",
};

/** Lo que pierde un bando en una ronda. Un guardián o un Bastión vacío pierden dados, no tropas. */
export function lossText(losses: Units, isGuard: boolean): string {
  const lost = countUnits(losses);
  if (isGuard)
    return lost > 0 ? `Pierde ${plural(lost, "dado", "dados")}.` : "No pierde ningún dado.";
  return lost > 0 ? `${lost > 1 ? "Mueren" : "Muere"} ${unitsText(losses)}.` : "Sin bajas.";
}

/** Con qué se defiende un sector además de sus tropas, o `null` si con nada. */
export function wallsText({ guardian, building, level, units, revealed }: Sector): string | null {
  if (!revealed) return null;
  if (guardian > 0) return `Su guardián tira ${plural(guardian, "dado", "dados")} de Coloso.`;
  const shields = plural(level, "escudo", "escudos");
  const empty = units.imp + units.colossus + units.hound === 0;
  if (building === "bastion")
    return empty
      ? `Sin tropas, su Bastión tira ${level * RULES.bastionGuards} dados de Coloso y suma ${shields}.`
      : `Su Bastión le da ${shields} en cada ronda.`;
  return building && !empty ? `Su edificio le da ${shields} en la primera ronda.` : null;
}
