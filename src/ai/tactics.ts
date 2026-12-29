// Qué táctica juega la IA en la próxima ronda de una batalla.
import {
  type Action,
  addUnits,
  countUnits,
  drawTactics,
  type GameView,
  isRouted,
  lossesOf,
  nextRandom,
  otherSide,
  playRound,
  type Seed,
  type Side,
  subtractUnits,
  type TacticId,
  type Units,
} from "../engine/index.ts";
import { clashAt, forecast, seedOf } from "./forecast.ts";
import { overlooks, type Skill } from "./skill.ts";

/** Veces que se prueba cada táctica contra lo que puede llevar el rival. */
const TRIES = 60;
/** Batallas de cada pronóstico del resto: bastan pocas, porque se promedian con las de los demás intentos. */
const REST = 10;
/** Lo que vale matar una tropa rival frente a perder una propia. */
const KILL = 0.8;

/** `prize` es lo que vale el sector para quien elige, contado en tropas propias. */
export function chooseTactic(view: GameView, skill: Skill, prize: number): Action {
  const { battle, viewer } = view;
  if (!battle) return { type: "endTurn" };
  const mine: Side = battle.orders.attack.length === 0 ? "attack" : "defense";
  const foe = otherSide(mine);
  const hand = battle.hands[mine].filter((id) => id !== null);
  const target = view.sectors[battle.to];
  const attacker = view.active;
  const played = battle.rounds.length;
  const clash = clashAt(view, attacker, battle.units, target, played);
  const { forces, guards } = clash;

  // La mano del rival no se ve: se supone una como la que robó, sin lo que ya ha enseñado.
  const army = addUnits(forces[foe].units, lossesOf(battle.rounds, foe));
  const shown = battle.rounds.map((round) => round[foe].tactic);

  const score = (tactic: TacticId): number => {
    // Las mismas tiradas para todas, para que solo cambie la táctica.
    const holder = { rng: seedOf(`${view.round} ${viewer} ${battle.to} ${played}`) as Seed };
    let sum = 0;
    for (let i = 0; i < TRIES; i++) {
      const options = drawTactics(holder, army).filter((id) => !shown.includes(id));
      const reply = options[Math.floor(nextRandom(holder) * options.length)];
      const spare = { rng: seedOf(`${i} ${view.round} ${played}`) as Seed };
      if (!reply) continue;
      const tactics = { [mine]: tactic, [foe]: reply } as Record<Side, TacticId>;
      const round = playRound(spare, forces, tactics);
      const left = (side: Side): Units => subtractUnits(forces[side].units, round[side].losses);
      const attack = left("attack");
      let win = 0;
      let lost = { attack: 0, defense: 0 };
      if (guards > 0) win = countUnits(attack) > 0 && isRouted(round, guards) ? 1 : 0;
      else {
        const change = view.sectors.map((s) =>
          s.id === target.id ? { ...s, units: left("defense") } : s,
        );
        const next = { ...view, sectors: change };
        if (countUnits(attack) > 0 && countUnits(left("defense")) === 0) win = 1;
        else if (countUnits(attack) > 0 && clash.rounds > 1)
          ({ win, lost } = forecast(
            clashAt(next, attacker, attack, change[target.id], played + 1),
            REST,
          ));
      }
      const fallen = countUnits(round[mine].losses) + lost[mine];
      const killed = guards > 0 ? 0 : countUnits(round[foe].losses) + lost[foe];
      sum += (mine === "attack" ? win : 1 - win) * prize + killed * KILL - fallen;
    }
    return sum / TRIES;
  };

  const known = hand.filter((id) => !overlooks(view, { type: "tactic", tactics: [id] }, skill));
  const options = known.length > 0 ? known : hand;
  const values = new Map(options.map((id) => [id, score(id)]));
  const [best] = options.toSorted((a, b) => (values.get(b) ?? 0) - (values.get(a) ?? 0));
  return { type: "tactic", tactics: [best] };
}
