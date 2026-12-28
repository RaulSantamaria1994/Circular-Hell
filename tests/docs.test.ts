import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import {
  BUILDING_IDS,
  BUILDINGS,
  CARD_IDS,
  CARDS,
  FACTION_IDS,
  RULES,
  UNIT_TYPES,
  UNITS,
} from "../src/engine/index.ts";
import { BUILDING_TEXT, CARD_TEXT, FACTION_TEXT, resourceText, UNIT_TEXT } from "../src/ui/text.ts";

const rules = readFileSync(new URL("../docs/REGLAS.md", import.meta.url), "utf8");

it("docs/REGLAS.md repite las tablas de los datos del juego", () => {
  const row = (...cells: (string | number)[]) => `| ${cells.join(" | ")} |`;
  const expected = [
    ...FACTION_IDS.map((id) => {
      const { name, sin, passive } = FACTION_TEXT[id];
      return row(name, sin, passive);
    }),
    ...UNIT_TYPES.map((id) => {
      const { name, note } = UNIT_TEXT[id];
      return row(name, UNITS[id].damage, resourceText("souls", UNITS[id].cost), note);
    }),
    ...UNIT_TYPES.map((id) => {
      const { many, elite } = UNIT_TEXT[id];
      return row(many, resourceText("brimstone", UNITS[id].training), elite);
    }),
    ...BUILDING_IDS.map((id) => {
      const { name, place, effects } = BUILDING_TEXT[id];
      return row(name, place, resourceText("brimstone", BUILDINGS[id].cost), ...effects);
    }),
    ...CARD_IDS.map((id) => {
      const { resource, cost, copies } = CARDS[id];
      return row(CARD_TEXT[id].name, resourceText(resource, cost), copies, CARD_TEXT[id].effect);
    }),
  ];
  for (const line of expected) expect(rules).toContain(line);
});

it("docs/REGLAS.md repite los valores generales", () => {
  const deck = CARD_IDS.reduce((sum, id) => sum + CARDS[id].copies, 0);
  for (const phrase of [
    `llega a ${RULES.dominionGoal} de Dominio`,
    `cerrar la ronda ${RULES.maxRounds}.`,
    `guardián de fuerza ${RULES.throneGuardian}`,
    `| Ciudadela | ${RULES.citadelSouls} almas y ${RULES.citadelBrimstone} azufre |`,
    `| Trono | ${RULES.throneDominion} de Dominio |`,
    `| Ganar una batalla atacando a otro demonio | ${RULES.battleDominion} |`,
    `Haces hasta ${RULES.actionsPerTurn}`,
    `Robas ${RULES.offeringCards} cartas`,
    `caben ${RULES.stackLimit} tropas`,
    `caben ${RULES.handLimit} cartas`,
    `${RULES.startingHand} cartas, ${RULES.startingSouls} almas y ${RULES.startingBrimstone} azufre`,
    `gana por ${RULES.pyrrhicMargin} o menos`,
    `El mazo tiene ${deck} cartas de ${CARD_IDS.length} clases`,
  ])
    expect(rules).toContain(phrase);
});
