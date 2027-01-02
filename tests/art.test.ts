import { readdirSync, readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { BUILDING_IDS, CARD_IDS, POWER_IDS, SIN_IDS } from "../src/engine/index.ts";
import { ART } from "../src/ui/art.tsx";

const files = readdirSync("src/ui/art", { encoding: "utf8", recursive: true })
  .filter((name) => name.endsWith(".webp"))
  .map((name) => name.replaceAll("\\", "/"));
const credits = readFileSync("docs/CREDITOS.md", "utf8");

it("cada imagen tiene su fila, con lo que es, el libro y la página", () => {
  const rows = credits
    .split("\n")
    .filter((line) => line.startsWith("| `") && line.includes(".webp`"))
    .map((line) => line.split("|").map((cell) => cell.trim()));
  const named = rows.flatMap(([, names]) =>
    [...names.matchAll(/`([\w/-]+\.webp)`/g)].map(([, name]) => name),
  );
  expect(named.toSorted()).toEqual(files.toSorted());
  for (const [, names, what, source] of rows) {
    expect(what, names).not.toBe("");
    expect(source, names).toMatch(/^\*.+\*, (p\. \d+|lámina \d+|hoja en blanco)/);
  }
});

it("cada carta, pecado, poder y edificio tiene su grabado, y ninguno sobra", () => {
  const ids = [...CARD_IDS, ...SIN_IDS, ...POWER_IDS, ...BUILDING_IDS];
  expect(Object.keys(ART).toSorted()).toEqual(ids.toSorted());
});

it("las imágenes no hacen lento el juego en un móvil", () => {
  const weigh = (names: string[]) =>
    names.reduce((sum, name) => sum + readFileSync(`src/ui/art/${name}`).length, 0);
  // Los de las carpetas se piden al ir a verlos; los demás hacen falta desde el principio.
  expect(weigh(files.filter((name) => !name.includes("/")))).toBeLessThan(400_000);
  expect(weigh(files.filter((name) => name.includes("/")))).toBeLessThan(600_000);
});
