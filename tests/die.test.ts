import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { Die, iconPath } from "../src/ui/icons.tsx";

it("cada cara del dado enseña tantos símbolos como suma, y lo dice", () => {
  for (const [mark, one] of [
    ["trident", "tridente"],
    ["shield", "escudo"],
  ] as const)
    for (let value = 1; value <= 6; value++) {
      const html = renderToStaticMarkup(createElement(Die, { value, mark }));
      expect(html.split(`d="${iconPath(mark)}"`)).toHaveLength(value + 1);
      expect(html).toContain(`aria-label="Dado: ${value} ${one}${value > 1 ? "s" : ""}"`);
    }
});
