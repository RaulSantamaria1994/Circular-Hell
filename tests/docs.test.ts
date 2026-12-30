import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import {
  BUILDING_IDS,
  BUILDINGS,
  CARD_IDS,
  CARDS,
  FACTION_IDS,
  faceOf,
  MISSION_IDS,
  MISSIONS,
  RULES,
  SIN_IDS,
  TACTIC_IDS,
  TACTICS,
  TACTICS_HAND,
  TECH_BRANCHES,
  UNIT_TYPES,
  UNITS,
} from "../src/engine/index.ts";
import {
  FACE_TEXT,
  needsText,
  STANCE_TEXT,
  TACTIC_TEXT,
  VERSION_TEXT,
} from "../src/ui/battleText.ts";
import {
  BUILDING_TEXT,
  CARD_TEXT,
  cardPriceText,
  FACTION_TEXT,
  MISSION_TEXT,
  needText,
  resourceText,
  SIN_TEXT,
  TECH_TEXT,
  techUnlock,
  UNIT_TEXT,
} from "../src/ui/text.ts";

const rules = readFileSync(new URL("../docs/REGLAS.md", import.meta.url), "utf8");

it("docs/REGLAS.md repite las tablas de los datos del juego", () => {
  const row = (...cells: (string | number)[]) => `| ${cells.join(" | ")} |`;
  const expected = [
    ...FACTION_IDS.map((id) => {
      const { name, passive } = FACTION_TEXT[id];
      return row(name, passive);
    }),
    ...SIN_IDS.map((id) => row(SIN_TEXT[id].name, SIN_TEXT[id].effect)),
    ...UNIT_TYPES.map((id) => {
      const { name, die, note } = UNIT_TEXT[id];
      const faces = [1, 2, 3, 4, 5, 6].map((value) => FACE_TEXT[faceOf(id, value, false)]);
      const { cost, elite } = UNITS[id];
      return row(
        name,
        resourceText("souls", cost),
        die,
        ...faces,
        `${TECH_TEXT[elite].name} II`,
        note,
      );
    }),
    ...TACTIC_IDS.flatMap((id) =>
      TACTICS[id].versions.map((version) => {
        const { name, effect } = VERSION_TEXT[version.id];
        const { deck, stance } = TACTICS[id];
        return row(
          TACTIC_TEXT[id],
          UNIT_TEXT[deck].name,
          STANCE_TEXT[stance],
          needsText(version),
          name,
          effect,
        );
      }),
    ),
    ...TECH_BRANCHES.map((id) => {
      const names = ([1, 2, 3] as const).map((level) => techUnlock(id, level).name);
      return row(TECH_TEXT[id].name, ...names);
    }),
    ...TECH_BRANCHES.map((id) => {
      const { name, detail } = techUnlock(id, 3);
      return row(name, detail);
    }),
    ...MISSION_IDS.map((id) =>
      row(MISSION_TEXT[id].name, MISSION_TEXT[id].goal, MISSIONS[id].dominion),
    ),
    ...BUILDING_IDS.map((id) => {
      const { name, place, effects } = BUILDING_TEXT[id];
      const { cost, tech } = BUILDINGS[id];
      const need = tech ? [needText(tech)] : [];
      return row(name, place, ...need, resourceText("brimstone", cost), ...effects);
    }),
    ...CARD_IDS.map((id) => {
      const { copies } = CARDS[id];
      return row(CARD_TEXT[id].name, copies, CARD_TEXT[id].effect);
    }),
  ];
  for (const line of expected) expect(rules).toContain(line);
});

it("docs/REGLAS.md repite los valores generales", () => {
  const deck = CARD_IDS.reduce((sum, id) => sum + CARDS[id].copies, 0);
  for (const phrase of [
    `llega a ${RULES.dominionGoal} de Dominio`,
    `cerrar la ronda ${RULES.maxRounds}.`,
    `En el centro está el Trono, con un guardián de fuerza ${RULES.throneGuardian}.`,
    `| Ciudadela | ${RULES.citadelSouls} almas y ${RULES.citadelBrimstone} azufre |`,
    `| Trono | ${RULES.throneDominion} de Dominio |`,
    `${RULES.publicMissions} misiones públicas`,
    `${RULES.secretMissions} misiones secretas`,
    `puedes cumplir ${RULES.claimsPerTurn[0]} por turno`,
    `cuestan ${RULES.techCost.join(", ")} azufre`,
    `| Tener el Trono en tu cosecha | ${RULES.throneDominion} |`,
    `Haces hasta ${RULES.actionsPerTurn}`,
    `Comprar una carta cuesta ${cardPriceText("baal")}`,
    `caben ${RULES.stackLimit} tropas`,
    `caben ${RULES.handLimit} cartas`,
    `${RULES.startingHand} carta, ${RULES.startingSouls} almas y ${RULES.startingBrimstone} azufre`,
    `da ${RULES.buildingDefense} escudo por nivel`,
    `dura hasta ${RULES.battleRounds} rondas`,
    `mínimo de ${TACTICS_HAND.min} y un máximo de ${TACTICS_HAND.max}`,
    `El mazo tiene ${deck} cartas de ${CARD_IDS.length} clases`,
  ])
    expect(rules).toContain(phrase);
});
