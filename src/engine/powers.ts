import { POWERS, RULES, UNIT_TYPES } from "./data.ts";
import type { Action, Player, PowerId, PublicState, UnitType } from "./types.ts";

type Owner = Pick<Player, "powers">;

/** Lo que suman los poderes de un jugador en algo que se cuenta. */
export const bonusOf = (
  { powers }: Owner,
  what: "souls" | "brimstone" | "cards" | "missions" | "rerolls" | "walls" | "reap",
): number => powers.reduce((sum, id) => sum + (POWERS[id][what] ?? 0), 0);

export const hasPower = ({ powers }: Owner, id: PowerId) => powers.includes(id);

/** Las tropas que un jugador tiene mejoradas. */
export const eliteOf = ({ powers }: Owner): UnitType[] =>
  UNIT_TYPES.filter((type) => powers.some((id) => POWERS[id].elite === type));

/** El azufre que le cuesta a un jugador su próximo poder. */
export const powerPrice = ({ powers }: Owner): number =>
  RULES.powerCost + powers.length * RULES.powerStep;

/** El poder de quien juega que deja hacer esto sin gastar acción, o `null`. */
export const powerFor = (
  { players, active, done }: Pick<PublicState, "players" | "active" | "done">,
  action: Action,
): PowerId | null =>
  players[active].powers.find((id) => {
    const { frees, once } = POWERS[id];
    return frees?.includes(action.type) && !(once && done.includes(action.type));
  }) ?? null;
