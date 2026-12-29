import {
  type BattleRound,
  type BattleSide,
  countUnits,
  type GameView,
  otherSide,
  RULES,
  type Side,
  TACTICS,
} from "../engine/index.ts";
import { STANCE_TEXT, VERSION_TEXT } from "./battleText.ts";
import type { LessonId } from "./guide.ts";
import { plural } from "./text.ts";

/** Qué enseña la guía al elegir táctica, según lo que ya se ha aprendido. */
export function choiceTips({ battle }: GameView, learned: LessonId[]): string[] {
  if (!battle) return [];
  const tips: string[] = [];
  if (!learned.includes("battle") && !learned.includes("duel"))
    tips.push(
      "La superioridad es de quien vence con su táctica. Si ninguna vence, de quien saca más cuernos. Con ella, tu táctica hace su efecto.",
    );
  if (battle.guards > 0) {
    if (!learned.includes("battle"))
      tips.push("Con un guardián hay una sola ronda, y él elige al azar.");
  } else if (!learned.includes("duel") && battle.rounds.length === 0)
    tips.push(
      `Entre demonios hay hasta ${RULES.battleRounds} rondas, y no puedes repetir táctica: guarda alguna para después.`,
    );
  return tips;
}

/** Quién se ha llevado la superioridad y por qué, visto desde un bando. */
function superiorityTip(round: BattleRound, mine: Side): string {
  const [me, rival] = [round[mine], round[otherSide(mine)]];
  const stance = (side: typeof me) => STANCE_TEXT[TACTICS[side.tactic].stance];
  const effect = me.version ? ` ${VERSION_TEXT[me.version].effect}` : "";
  if (rival.beaten)
    return `Tu ${stance(me)} vence a su ${stance(rival)}: la superioridad es tuya.${effect}`;
  if (me.beaten)
    return `Su ${stance(rival)} vence a tu ${stance(me)}: tu táctica no hace efecto y la superioridad es suya.`;
  const horns = `Ninguna táctica vence a la otra, y mandan los cuernos: tú tienes ${me.support} y tu rival, ${rival.support}.`;
  if (round.superior === null) return `${horns} Empate: nadie tiene la superioridad.`;
  return round.superior === mine
    ? `${horns} La superioridad es tuya.${effect}`
    : `${horns} La superioridad es suya.`;
}

/** Explica una ronda a quien está aprendiendo. */
export function roundTips(round: BattleRound, mine: Side): string[] {
  const [me, rival] = [round[mine], round[otherSide(mine)]];
  const blow = (from: typeof me, to: typeof me) =>
    `${plural(from.attack, "tridente", "tridentes")} contra ${plural(to.guard, "escudo", "escudos")}`;
  return [
    superiorityTip(round, mine),
    `Tú golpeas con ${blow(me, rival)}, y tu rival, con ${blow(rival, me)}. Cada tridente que pasa mata una tropa, si ninguna táctica lo cambia.`,
  ];
}

const isWiped = ({ units, losses }: BattleSide) => countUnits(losses) === countUnits(units);

/** Por qué ha acabado así una batalla. */
export function endTip(
  battle: { attack: BattleSide; defense: BattleSide; attackerWins: boolean; guards: number },
  mine: Side,
): string {
  const { attack, defense, attackerWins, guards } = battle;
  if (!attackerWins && isWiped(attack))
    return guards === 0 && isWiped(defense)
      ? "Han muerto todos a la vez, así que el sector sigue siendo de quien lo defendía."
      : "No queda nadie atacando, así que el sector sigue como estaba.";
  if (guards > 0)
    return attackerWins
      ? "Quien guarda el sector se va si pierde todos sus dados, o si pierde más que quien ataca."
      : "Quien guarda el sector no ha perdido más que quien ataca, así que se queda con toda su fuerza.";
  if (attackerWins) return "No queda nadie defendiendo, y el sector cambia de dueño.";
  return mine === "attack"
    ? "Para conquistar hay que matar a todos los que defienden. Con más tropas que el rival es más fácil."
    : "Has conservado el sector: quien defiende gana si le queda alguna tropa tras la última ronda.";
}
