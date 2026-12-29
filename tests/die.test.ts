import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { type Face, UNIT_TYPES } from "../src/engine/index.ts";
import { FACE_TEXT } from "../src/ui/battleText.ts";
import { Die, type IconName, iconPath } from "../src/ui/icons.tsx";
import { UNIT_TEXT } from "../src/ui/text.ts";

const SYMBOLS: Record<Face, IconName[]> = {
  miss: ["miss"],
  attack: ["trident"],
  guard: ["shield"],
  support: ["horn"],
  both: ["horn", "shield"],
  either: ["horn", "shield"],
};

it("cada cara del dado enseña sus símbolos y no otros, y lo dice", () => {
  const pictures = new Set<string>();
  for (const unit of UNIT_TYPES)
    for (const [face, symbols] of Object.entries(SYMBOLS) as [Face, IconName[]][]) {
      const html = renderToStaticMarkup(createElement(Die, { unit, face }));
      for (const name of ["miss", "trident", "shield", "horn"] as const)
        expect(html.includes(`d="${iconPath(name)}"`), `${face} ${name}`).toBe(
          symbols.includes(name),
        );
      expect(html).toContain(`aria-label="${UNIT_TEXT[unit].name}: ${FACE_TEXT[face]}"`);
      pictures.add(html);
    }
  // Las dos caras dobles de la ligera también se distinguen.
  expect(pictures.size).toBe(UNIT_TYPES.length * Object.keys(SYMBOLS).length);
});

it("un dado anulado lo dice y se ve apagado", () => {
  const html = renderToStaticMarkup(
    createElement(Die, { unit: "imp", face: "attack", lost: true }),
  );
  expect(html).toContain("anulado");
  expect(html).toContain("lost");
});
