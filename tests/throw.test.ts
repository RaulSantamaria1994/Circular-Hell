import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { type Face, faceOf, UNIT_TYPES, type UnitType } from "../src/engine/index.ts";
import { Die } from "../src/ui/icons.tsx";
import { shownFace } from "../src/ui/useThrow.ts";

const facesOf = (unit: UnitType) => [1, 2, 3, 4, 5, 6].map((value) => faceOf(unit, value, false));

describe("tirar los dados", () => {
  it("antes de caer, un dado no dice nada de su resultado", () => {
    for (const unit of UNIT_TYPES)
      for (let index = 0; index < 10; index++)
        for (const [phase, ticks] of [
          ["ready", 1],
          ["shaking", 40],
          ["rolling", 4 + index],
        ] as const)
          for (let tick = 0; tick < ticks; tick++) {
            const shown = facesOf(unit).map((face) =>
              shownFace({ unit, face }, index, phase, tick),
            );
            expect(new Set(shown.map(({ face }) => face)).size).toBe(1);
            expect(shown.every(({ thrown }) => !thrown)).toBe(true);
            // Con «reducir movimiento» no se pasa del principio: nada que parezca un resultado.
            const blank = phase === "ready" || (phase === "shaking" && tick === 0);
            if (blank) expect(shown[0].face).toBeNull();
            else expect(facesOf(unit)).toContain(shown[0].face);
          }
  });

  it("cada dado cae en la cara que ha dicho el motor, uno detrás de otro", () => {
    for (const unit of UNIT_TYPES)
      for (const face of ["attack", "miss"] as Face[])
        for (let index = 0; index < 10; index++) {
          expect(shownFace({ unit, face }, index, "rolling", 3 + index).thrown).toBe(false);
          for (const tick of [4 + index, 30])
            expect(shownFace({ unit, face }, index, "rolling", tick)).toEqual({
              face,
              thrown: true,
            });
          expect(shownFace({ unit, face }, index, "landed", 0)).toEqual({ face, thrown: true });
        }
  });

  it("un dado sin tirar lo dice, y el que rueda no lee la cara que pasa", () => {
    const html = (face: Face | null) =>
      renderToStaticMarkup(createElement(Die, { unit: "imp", face, thrown: false }));
    expect(html(null)).toContain("sin tirar");
    expect(html(null).match(/<path/g)).toHaveLength(1);
    expect(html("attack")).toContain("sin tirar");
    expect(html("attack")).not.toContain("ataque");
  });
});
