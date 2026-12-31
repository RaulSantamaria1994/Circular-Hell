// Nombres y textos de las tácticas y los dados.
import {
  type BattleRound,
  BEATS,
  bonusOf,
  countUnits,
  type Die,
  type Face,
  type GameView,
  otherSide,
  REROLLS,
  RULES,
  type Sector,
  type Side,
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
import { capital, POWER_TEXT, plural, UNIT_TEXT, unitsText } from "./text.ts";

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

/** Las tropas que piden todas las versiones de una táctica. */
const allNeeds = (tactic: TacticId) => TACTICS[tactic].versions.map(needsText).join(", o ");

/** Contra qué sirve una táctica y qué le hace falta para hacer efecto con estas tropas. */
export function chooseText(tactic: TacticId, units: Units): string {
  const { stance } = TACTICS[tactic];
  const rival = (Object.keys(BEATS) as Stance[]).find((other) => BEATS[other] === stance) ?? stance;
  const version = versionOf(tactic, units);
  const when = !version
    ? `Pide ${allNeeds(tactic)}.`
    : REROLLS.has(version.id)
      ? "Hace efecto aunque no tengas la superioridad."
      : "Hace efecto si tienes la superioridad.";
  return `Vence a ${STANCE_TEXT[BEATS[stance]]} y pierde contra ${STANCE_TEXT[rival]}. ${when}`;
}

/** Las que quitan dados al rival, y que no hacen nada si solo ha sacado fallos y cuernos. */
const TAKES: ReadonlySet<VersionId> = new Set<VersionId>(["harass", "guerrilla", "feint", "first"]);

/** Qué ha hecho la táctica de un bando en una ronda, y por qué. Se lee igual desde los dos bandos. */
export function tacticNotes(round: BattleRound, side: Side): string[] {
  const { tactic, version, beaten } = round[side];
  const order = TACTICS[tactic].versions.find(({ id }) => id === version)?.order;
  const kills = killsText(order ?? TACTICS[tactic].order);
  if (!version) return [`Pide ${allNeeds(tactic)}. Sin esas tropas no hace efecto.`, kills];
  let result = "No ha hecho efecto: pide la superioridad, y este bando no la tiene.";
  if (beaten) result = "No ha hecho efecto, porque la otra táctica la ha vencido.";
  else if (REROLLS.has(version)) result = "Ha hecho efecto: solo pide que no la venzan.";
  else if (
    round.superior === side &&
    TAKES.has(version) &&
    !round[otherSide(side)].dice.some(({ lost }) => lost)
  )
    result = "Se ha aplicado, pero el otro bando no ha perdido ningún dado.";
  else if (round.superior === side)
    result = "Ha hecho efecto, porque este bando tiene la superioridad.";
  return [`Para quien la juega: «${VERSION_TEXT[version].effect}»`, result, kills];
}

/** Los dados que duplica Martillo y yunque: los de la clase, Coloso o Cerbero, con más ataques. */
function doubled(dice: Die[]): UnitType {
  const attacks = (type: UnitType) =>
    dice.filter(({ unit, face, lost }) => unit === type && face === "attack" && !lost).length;
  return attacks("hound") > attacks("colossus") ? "hound" : "colossus";
}

/** Qué ha hecho un dado en una ronda. */
export function dieNote(round: BattleRound, side: Side, { unit, face, lost }: Die): string {
  const rival = round[otherSide(side)];
  const name = capital(FACE_TEXT[face]);
  const decided = round[side].beaten || rival.beaten;
  if (lost) {
    const thief = rival.version ? `, ${VERSION_TEXT[rival.version].name}` : "";
    // Los apoyos se cuentan antes de que la táctica quite dados.
    const before =
      face === "both" && !decided ? " Antes, su cuerno sí ha contado para la superioridad." : "";
    return `${name}. No cuenta: se lo ha quitado la otra táctica${thief}.${before}`;
  }
  // Las tácticas que cambian lo que vale un dado: la de este bando y la del otro.
  const own = round.superior === side ? round[side].version : null;
  const foe = round.superior === otherSide(side) ? rival.version : null;
  const by = (id: VersionId) => `por ${VERSION_TEXT[id].name}`;

  const blow = own === "pincer" ? `como un ataque, ${by(own)}` : null;
  const horn = decided
    ? blow
      ? `El cuerno cuenta ${blow}.`
      : "El cuerno no decide nada, porque una táctica ya ha decidido la superioridad."
    : `El cuerno cuenta para la superioridad${blow ? ` y ${blow}` : ""}.`;

  let shield = "El escudo detiene un ataque.";
  if (own === "armored" || own === "unstoppable")
    shield += ` También cuenta como un ataque, ${by(own)}.`;
  if (foe === "flank" || foe === "pincer")
    shield += ` No protege a la tropa más escasa, ${by(foe)}.`;

  let trident = "Mata una tropa del otro bando si ningún escudo lo detiene.";
  if (own === "unstoppable") trident += ` También cuenta como un escudo, ${by(own)}.`;
  if (own === "anvil" && unit === doubled(round[side].dice))
    trident += ` Vale por dos, ${by(own)}.`;
  if (own === "flank" || own === "pincer")
    trident += ` Contra la tropa más escasa no valen escudos, ${by(own)}.`;
  if (foe === "together") trident += ` Matar a cada tropa cuesta dos ataques, ${by(foe)}.`;
  if (foe === "shields") trident += ` Matar a cada Coloso cuesta dos ataques, ${by(foe)}.`;
  if (foe === "pikes") trident += ` También suma un ataque al otro bando, ${by(foe)}.`;

  const said: Record<Face, string> = {
    miss: "No hace nada.",
    attack: trident,
    guard: shield,
    support: horn,
    both: `${shield} ${horn}`,
    either: decided
      ? `Vale solo un símbolo, porque una táctica ya ha decidido la superioridad. ${shield}`
      : `Vale solo un símbolo. ${horn}`,
  };
  return `${name}. ${said[face]}`;
}

/** Lo que pierde un bando en una ronda. Un guardián o un Bastión vacío pierden dados, no tropas. */
export function lossText(losses: Units, isGuard: boolean): string {
  const lost = countUnits(losses);
  if (isGuard)
    return lost > 0 ? `Pierde ${plural(lost, "dado", "dados")}.` : "No pierde ningún dado.";
  return lost > 0 ? `${lost > 1 ? "Mueren" : "Muere"} ${unitsText(losses)}.` : "Sin bajas.";
}

/** Con qué se defiende un sector además de sus tropas, o `null` si con nada. */
export function wallsText({ players }: Pick<GameView, "players">, sector: Sector): string | null {
  const { guardian, building, level, units, revealed, owner } = sector;
  if (!revealed) return null;
  if (guardian > 0) return `Su guardián tira ${plural(guardian, "dado", "dados")} de Coloso.`;
  const shields = plural(level, "escudo", "escudos");
  if (countUnits(units) === 0)
    return building === "bastion"
      ? `Sin tropas, su Bastión tira ${level * RULES.bastionGuards} dados de Coloso y suma ${shields}.`
      : null;
  const lines: string[] = [];
  if (building === "bastion") lines.push(`Su Bastión le da ${shields} en cada ronda.`);
  else if (building) lines.push(`Su edificio le da ${shields} en la primera ronda.`);
  const hide = owner === null ? 0 : bonusOf(players[owner], "walls");
  if (hide > 0)
    lines.push(
      `${POWER_TEXT.hide.name} le da ${plural(hide, "escudo", "escudos")}${building ? " más" : ""} en la primera ronda.`,
    );
  return lines.join(" ") || null;
}
