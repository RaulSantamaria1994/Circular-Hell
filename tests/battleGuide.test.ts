import { describe, expect, it } from "vitest";
import {
  type Action,
  type BattleRound,
  type GameState,
  noUnits,
  type RoundSide,
  viewFor,
} from "../src/engine/index.ts";
import { choiceTips, endTip, roundTips } from "../src/ui/battleGuide.ts";
import { guidedMatch, LESSONS, learn, promptOf } from "../src/ui/guide.ts";
import { act, army, place, sectorAt, settle } from "./helpers.ts";

const part = (change: Partial<RoundSide>): RoundSide => ({
  tactic: "clash",
  version: null,
  beaten: false,
  dice: [],
  attack: 0,
  guard: 0,
  support: 0,
  losses: noUnits(),
  ...change,
});

/** Baal, junto a un sector del anillo medio con esta guarnición o con un guardián. */
function atGate(owner: 1 | null) {
  const state = settle(guidedMatch().state);
  const from = sectorAt(state, 3, 0);
  place(from, 0, { colossus: 3 });
  const to = sectorAt(state, 2, 0);
  Object.assign(to, { revealed: true, guardian: owner === null ? 2 : 0, building: null });
  if (owner !== null) place(to, owner, { imp: 3 });
  const march = { type: "march", from: from.id, to: to.id, units: from.units } as const;
  return { state, march, fight: act(state, march) };
}
const tactic = (state: GameState): Action => {
  const id = state.battle?.hands[state.active === 0 ? "attack" : "defense"][0];
  if (!id) throw new Error("No hay táctica que jugar.");
  return { type: "tactic", tactics: [id] };
};

describe("la guía dentro de una batalla", () => {
  it("la primera vez explica la superioridad, y con un guardián, que hay una ronda", () => {
    const { state, march, fight } = atGate(null);
    expect(learn([], state, march)).not.toContain("battle");
    const [first, second, ...rest] = choiceTips(viewFor(fight, 0), []);
    expect(first).toMatch(/superioridad/);
    expect(second).toMatch(/una sola ronda/);
    expect(rest).toEqual([]);
    expect(learn([], fight, tactic(fight))).toEqual(["battle"]);
    expect(choiceTips(viewFor(fight, 0), ["battle"])).toEqual([]);
  });

  it("la primera entre demonios explica las tres rondas, aunque sea la primera de todas", () => {
    const { fight } = atGate(1);
    expect(choiceTips(viewFor(fight, 0), [])).toHaveLength(2);
    expect(choiceTips(viewFor(fight, 0), ["battle"])).toEqual([expect.stringMatching(/3 rondas/)]);
    expect(learn([], fight, tactic(fight))).toEqual(["duel"]);
    expect(choiceTips(viewFor(fight, 0), ["battle", "duel"])).toEqual([]);
  });

  it("defenderse de un demonio deja pendiente la lección del guardián", () => {
    const { fight } = atGate(null);
    expect(choiceTips(viewFor(fight, 0), ["duel"])).toEqual([
      expect.stringMatching(/una sola ronda/),
    ]);
    expect(learn(["duel"], fight, tactic(fight))).toEqual(["duel", "battle"]);
  });

  it("para el guardián no lleva contra un rival, ni vale su Bastión vacío", () => {
    const rival = atGate(1);
    const { leads } = LESSONS.battle;
    expect(leads?.(rival.state, rival.march)).toBe(false);
    const guarded = atGate(null);
    expect(leads?.(guarded.state, guarded.march)).toBe(true);
    const target = rival.state.sectors[rival.march.to];
    Object.assign(target, { units: noUnits(), building: "bastion", level: 1 });
    const fight = act(rival.state, rival.march);
    expect(fight.battle?.guards).toBeGreaterThan(0);
    expect(learn([], fight, tactic(fight))).toEqual([]);
  });

  it("a quien atacan también se lo explica", () => {
    const state = settle(guidedMatch().state);
    const mine = sectorAt(state, 2, 0);
    Object.assign(mine, { revealed: true, guardian: 0 });
    place(mine, 0, { colossus: 3 });
    const from = sectorAt(state, 2, 1);
    Object.assign(from, { revealed: true, guardian: 0 });
    place(from, 1, { imp: 3 });
    state.active = 1;
    const fight = act(state, { type: "march", from: from.id, to: mine.id, units: from.units });
    expect(choiceTips(viewFor(fight, 0), [])).toHaveLength(2);
  });

  it("para el duelo ilumina desde dónde se llega a un rival con tropas", () => {
    const { state, march } = atGate(1);
    const desk = { myTurn: true, sector: null, ready: false, tab: "missions", confirming: false };
    const { hints } = promptOf("duel", { ...desk, view: viewFor(state, 0) } as never);
    expect(hints).toEqual([march.from]);
    const { state: empty } = atGate(null);
    const none = promptOf("duel", { ...desk, view: viewFor(empty, 0) } as never);
    expect(none).toEqual({ now: expect.stringMatching(/No llegas/), hints: [] });
  });
});

describe("la explicación de una ronda", () => {
  const round = (
    attack: Partial<RoundSide>,
    defense: Partial<RoundSide>,
    superior: string | null,
  ) => ({ attack: part(attack), defense: part(defense), superior }) as BattleRound;

  it.each([
    [round({ version: "spearhead" }, { beaten: true }, "attack"), /vence a su.*es tuya\. \+1 tri/],
    [round({ beaten: true, version: "spearhead" }, {}, "defense"), /vence a tu.*es suya\.$/],
    [round({ support: 2 }, { support: 1 }, "attack"), /tienes 2 y tu rival, 1\..*es tuya/],
    [round({ support: 0 }, { support: 1 }, "defense"), /tienes 0 y tu rival, 1\..*es suya/],
    [round({ support: 1 }, { support: 1 }, null), /Empate/],
  ])("dice de quién es la superioridad y por qué (%#)", (played, text) => {
    expect(roundTips(played, "attack")[0]).toMatch(text);
  });

  it("cuenta los golpes desde el bando de quien mira", () => {
    const played = round({ attack: 3, guard: 1 }, { attack: 1, guard: 2 }, null);
    expect(roundTips(played, "attack")[1]).toMatch(
      /^Tú golpeas con 3 tridentes contra 2 escudos, y tu rival, con 1 tridente contra 1 escudo\./,
    );
    expect(roundTips(played, "defense")[1]).toMatch(/^Tú golpeas con 1 tridente contra 1 escudo,/);
  });

  it("al acabar dice por qué se queda el sector quien se lo queda", () => {
    const side = { player: 0 as const, units: army({ hound: 2 }), losses: army({ hound: 1 }) };
    const end = (attackerWins: boolean, guards: number, mine: "attack" | "defense" = "attack") =>
      endTip({ attack: side, defense: side, attackerWins, guards }, mine);
    expect(end(true, 2)).toMatch(/se va/);
    expect(end(false, 2)).toMatch(/toda su fuerza/);
    expect(end(true, 0)).toMatch(/cambia de dueño/);
    expect(end(false, 0)).toMatch(/hay que matar a todos/);
    expect(end(false, 0, "defense")).toMatch(/Has conservado/);
  });

  it("si no queda nadie atacando, no dice que falten bajas", () => {
    const alive = { player: 0 as const, units: army({ hound: 2 }), losses: army({ hound: 1 }) };
    const dead = { ...alive, losses: army({ hound: 2 }) };
    const end = (defense: typeof alive, guards: number, mine: "attack" | "defense") =>
      endTip({ attack: dead, defense, attackerWins: false, guards }, mine);
    for (const mine of ["attack", "defense"] as const) {
      expect(end(dead, 0, mine)).toMatch(/muerto todos a la vez/);
      expect(end(alive, 0, mine)).toMatch(/No queda nadie atacando/);
    }
    // El guardián no tiene tropas: sus dados perdidos no cuentan como bajas.
    const guardian = { player: 0 as const, units: noUnits(), losses: noUnits() };
    expect(end(guardian, 2, "attack")).toMatch(/No queda nadie atacando/);
  });
});
