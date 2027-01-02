import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { type GameState, noUnits, viewFor } from "../src/engine/index.ts";
import { BattleReport } from "../src/ui/BattleDialogs.tsx";
import { lossText } from "../src/ui/battleText.ts";
import { hear } from "../src/ui/sound.ts";
import { act, army, finish, lastEvent, openGame, place, sectorAt } from "./helpers.ts";

/** El resultado, ya acabado, de atacar con cinco Colosos lo que `defend` ponga enfrente. */
function report(
  defend: (target: GameState["sectors"][number]) => void,
  { thrown = true } = {},
): string {
  const state = openGame();
  const from = sectorAt(state, 3, 0);
  const to = sectorAt(state, 2, 0);
  Object.assign(to, { revealed: true, guardian: 0, building: null });
  defend(to);
  place(from, 0, { colossus: 5 });
  const end = finish(act(state, { type: "march", from: from.id, to: to.id, units: from.units }));
  const battle = lastEvent(end, "battle");
  const heard = new Set<string>();
  if (thrown) for (const i of battle.rounds.keys()) hear(heard, battle.id, i);
  return renderToStaticMarkup(
    createElement(BattleReport, {
      view: viewFor(end, 0),
      humans: [true, false, false, false],
      battle,
      seen: 3,
      heard,
      onClose: () => undefined,
    }),
  );
}

it("un guardián pierde dados y las tropas mueren", () => {
  const losses = { ...noUnits(), colossus: 1 };
  expect(lossText(losses, true)).toBe("Pierde 1 dado.");
  expect(lossText({ ...losses, colossus: 2 }, true)).toBe("Pierde 2 dados.");
  expect(lossText(noUnits(), true)).toBe("No pierde ningún dado.");
  expect(lossText(losses, false)).toBe("Muere 1 Coloso.");
  expect(lossText({ ...losses, hound: 1 }, false)).toMatch(/^Mueren 1 Coloso/);
  expect(lossText(noUnits(), false)).toBe("Sin bajas.");
});

it("el resultado habla de dados con un guardián o un Bastión vacío, y de bajas entre tropas", () => {
  const guardian = report((to) => Object.assign(to, { guardian: 2 }));
  const bastion = report((to) =>
    Object.assign(to, { owner: 1, building: "bastion", level: 1, units: noUnits() }),
  );
  for (const html of [guardian, bastion]) {
    // Solo un bando pierde dados. Quien ataca sigue teniendo bajas.
    expect(html.match(/Pierde \d dados?\.|No pierde ningún dado\./g)).toHaveLength(1);
    expect(html.match(/de 2 dados perdidos/g)).toHaveLength(1);
    expect(html.match(/de 5 bajas/g)).toHaveLength(1);
  }
  const troops = report((to) => Object.assign(to, { owner: 1, units: army({ hound: 2 }) }));
  expect(troops).not.toMatch(/dados?\.|dados perdidos/);
  expect(troops.match(/\d de \d bajas/g)).toHaveLength(2);
});

it("hasta tirar los dados no se dice quién gana ni qué ha salido", () => {
  const defend = (to: GameState["sectors"][number]) =>
    Object.assign(to, { owner: 1, units: army({ hound: 2 }) });
  const [before, after] = [report(defend, { thrown: false }), report(defend)];
  expect(after).toMatch(/<h2>(Gana .+|.+ resiste)<\/h2>/);
  // El título dice lo mismo si la batalla sigue, y cuántas rondas hay no se sabe todavía.
  expect(before).toMatch(/<h2>Ronda \d de 3<\/h2>/);
  expect(before).not.toContain("segments");
  expect(before).toContain("Tirar los dados");
  expect(before).not.toMatch(/Superioridad|\d de \d bajas/);
  const faces = (html: string) => html.match(/aria-label="(Coloso|Cerbero): [^"]+"/g) ?? [];
  expect(faces(before).every((label) => label.includes("sin tirar"))).toBe(true);
  expect(faces(after).some((label) => label.includes("sin tirar"))).toBe(false);
  // Lo que ocupa su sitio sin contarse todavía.
  expect(before.match(/untold/g)).toHaveLength(4);
});
