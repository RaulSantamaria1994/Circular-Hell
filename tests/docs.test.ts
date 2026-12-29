import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import {
  BUILDING_IDS,
  BUILDINGS,
  CARD_IDS,
  CARDS,
  FACTION_IDS,
  MISSION_IDS,
  MISSIONS,
  RULES,
  TECH_BRANCHES,
  UNIT_TYPES,
  UNITS,
} from "../src/engine/index.ts";
import {
  BUILDING_TEXT,
  CARD_TEXT,
  CHAMPION_TEXT,
  FACTION_TEXT,
  MISSION_TEXT,
  needText,
  resourceText,
  TECH_TEXT,
  techUnlock,
  UNIT_TEXT,
} from "../src/ui/text.ts";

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
      const { damage, cost, tech } = UNITS[id];
      return row(
        name,
        damage,
        resourceText("souls", cost),
        tech ? needText(tech) : "Ninguna",
        note,
      );
    }),
    ...UNIT_TYPES.flatMap((id) => {
      const { many, elite } = UNIT_TEXT[id];
      const { training } = UNITS[id];
      return training && elite ? [row(many, resourceText("brimstone", training), elite)] : [];
    }),
    ...FACTION_IDS.map((id) =>
      row(FACTION_TEXT[id].name, CHAMPION_TEXT[id].name, CHAMPION_TEXT[id].note),
    ),
    ...TECH_BRANCHES.map((id) => {
      const names = ([1, 2, 3] as const).map((level) => techUnlock(id, level, null).name);
      return row(TECH_TEXT[id].name, ...names, TECH_TEXT[id].free);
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
    `${RULES.publicMissions} misiones públicas`,
    `${RULES.secretMissions} misiones secretas`,
    `puedes cumplir ${RULES.claimsPerTurn[0]} por turno`,
    `cuestan ${RULES.techCost.join(", ")} azufre`,
    `| Tener el Trono en tu cosecha | ${RULES.throneDominion} |`,
    `Haces hasta ${RULES.actionsPerTurn}`,
    `Robas ${RULES.offeringCards} cartas`,
    `caben ${RULES.stackLimit} tropas`,
    `caben ${RULES.handLimit} cartas`,
    `${RULES.startingHand} cartas, ${RULES.startingSouls} almas y ${RULES.startingBrimstone} azufre`,
    `suma +${RULES.buildingDefense} por nivel al ejército que lo defiende`,
    `suma +${RULES.buildingDefense} por nivel de ese edificio`,
    `gana por ${RULES.pyrrhicMargin} o menos`,
    `El mazo tiene ${deck} cartas de ${CARD_IDS.length} clases`,
  ])
    expect(rules).toContain(phrase);
});
