import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import {
  type BattleRound,
  BEATS,
  type Force,
  playRound,
  REROLLS,
  type Side,
  TACTIC_IDS,
  TACTICS,
  UNIT_TYPES,
  versionOf,
} from "../src/engine/index.ts";
import {
  chooseText,
  dieNote,
  killsText,
  STANCE_TEXT,
  tacticNotes,
  VERSION_TEXT,
} from "../src/ui/battleText.ts";
import { GLOSSARY, MEANING } from "../src/ui/glossary.ts";
import { Rules } from "../src/ui/Rules.tsx";
import { army } from "./helpers.ts";

const SIDES: Side[] = ["attack", "defense"];
const force = (units: Force["units"]): Force => ({ units, elite: [], rerolls: 0, walls: 0 });

/** Varias rondas de cada pareja de tácticas, con ejércitos de varias formas. */
function* rounds(): Generator<BattleRound> {
  const armies = [
    army({ imp: 3, colossus: 1, hound: 1 }),
    army({ imp: 1, hound: 2 }),
    army({ colossus: 4 }),
  ];
  let rng = 1;
  for (const attack of TACTIC_IDS)
    for (const defense of [...TACTIC_IDS, ...TACTIC_IDS, ...TACTIC_IDS, ...TACTIC_IDS]) {
      const holder = { rng: rng++ };
      const units = armies[rng % 3];
      const other = armies[(rng >> 2) % 3];
      yield playRound(holder, { attack: force(units), defense: force(other) }, { attack, defense });
    }
}

describe("lo que se lee al tocar el resultado de una ronda", () => {
  it("cada dado cuenta lo mismo que en el motor", () => {
    const seen = new Set<string>();
    for (const round of rounds())
      for (const side of SIDES) {
        const part = round[side];
        const notes = part.dice.map((die) => dieNote(round, side, die));
        for (const note of notes) seen.add(note);
        const said = (text: RegExp) => notes.filter((note) => text.test(note)).length;
        // Los apoyos no los cambia ninguna táctica.
        const decided = part.beaten || round[side === "attack" ? "defense" : "attack"].beaten;
        const horns = said(/(cuenta|contado) para la superioridad/);
        if (!decided) expect(horns).toBe(part.support);
        else expect(horns).toBe(0);
        // Sin un efecto que sume, ataques y defensas son los de los dados.
        const adds = round.superior === side && part.version && !REROLLS.has(part.version);
        if (adds) continue;
        expect(said(/^Ataque\. Mata/)).toBe(part.attack);
        expect(said(/El escudo detiene un ataque/)).toBe(part.guard);
        expect(said(/No cuenta: /)).toBe(part.dice.filter((die) => die.lost).length);
      }
    const all = [...seen].join("\n");
    expect(all).toContain("su cuerno sí ha contado");
    expect(all).toContain("El cuerno cuenta como un ataque, por Maniobra de pinza.");
    expect(all).toContain(`la otra táctica, ${VERSION_TEXT.feint.name}.`);
    expect(all).toContain("Fallo. No hace nada.");
  });

  it("la táctica dice si ha hecho efecto y por qué", () => {
    const seen = new Set<string>();
    for (const round of rounds())
      for (const side of SIDES) {
        const { version, beaten, tactic } = round[side];
        const text = tacticNotes(round, side).join(" ");
        const worked = version && !beaten && (REROLLS.has(version) || round.superior === side);
        expect(/Ha hecho efecto/.test(text)).toBe(Boolean(worked));
        expect(text).toMatch(/Mata por orden: /);
        if (version) {
          expect(text).toContain(VERSION_TEXT[version].effect);
          const own = TACTICS[tactic].versions.find(({ id }) => id === version);
          if (own?.order) expect(text).toContain(killsText(own.order));
        } else expect(text).toMatch(/^Pide .+\. Sin esas tropas no hace efecto\./);
        seen.add(text.replace(/«.*»/, "").replace(/Mata por.*/, ""));
      }
    expect(seen.size).toBeGreaterThan(4);
  });
});

it("al elegir, cada táctica dice a cuál vence, cuál la vence y qué necesita", () => {
  const all = army({ imp: 2, colossus: 2, hound: 2 });
  for (const id of TACTIC_IDS) {
    const { stance } = TACTICS[id];
    const text = chooseText(id, all);
    const [, wins, loses] = text.match(/^Vence a (\S+) y pierde contra (\S+)\./) ?? [];
    expect(wins).toBe(STANCE_TEXT[BEATS[stance]]);
    expect(loses).not.toBe(wins);
    expect(loses).not.toBe(STANCE_TEXT[stance]);
    const version = versionOf(id, all);
    expect(text).toContain(
      version && REROLLS.has(version.id) ? "aunque no tengas" : "si tienes la superioridad",
    );
    expect(chooseText(id, army({}))).toMatch(/Pide \d/);
  }
});

describe("Reglas", () => {
  const html = renderToStaticMarkup(createElement(Rules, { onClose: () => undefined }));
  const chapters = [...html.matchAll(/<summary><h3>(.*?)<\/h3>/g)].map(([, title]) => title);

  it("van por capítulos, cerrados, y el primero son los símbolos", () => {
    expect(chapters[0]).toBe("Qué es cada cosa");
    expect(chapters).toHaveLength(html.match(/<details/g)?.length ?? 0);
    expect(new Set(chapters).size).toBe(chapters.length);
    expect(html).not.toMatch(/<details[^>]* open/);
  });

  it("explican una vez cada símbolo del juego", () => {
    const icons = GLOSSARY.flatMap((group) => group.icons);
    expect(icons.toSorted()).toEqual(Object.keys(MEANING).toSorted());
    const first = html.slice(0, html.indexOf(`<h3>${chapters[1]}`));
    for (const [name, line] of Object.values(MEANING)) {
      expect(first).toContain(`<b>${name}.</b> ${line}`);
      expect(line, name).toMatch(/^[A-ZÁÉÍÓÚ+].*[.]$/);
    }
    for (const type of UNIT_TYPES) expect(icons).toContain(type);
  });
});
