import { readdirSync, readFileSync } from "node:fs";
import { expect, it } from "vitest";

const files = readdirSync("src/ui/art");
const credits = readFileSync("docs/CREDITOS.md", "utf8");

it("cada imagen tiene su fila, con lo que es, el libro y la página", () => {
  const rows = credits
    .split("\n")
    .filter((line) => line.startsWith("| `"))
    .map((line) => line.split("|").map((cell) => cell.trim()));
  const named = rows.flatMap(([, names]) =>
    [...names.matchAll(/`([\w-]+\.webp)`/g)].map(([, name]) => name),
  );
  expect(named.toSorted()).toEqual(files.toSorted());
  for (const [, names, what, source] of rows) {
    expect(what, names).not.toBe("");
    expect(source, names).toMatch(/^\*.+\*, (p\. \d+|hoja en blanco)/);
  }
});

it("las imágenes no hacen lento el juego en un móvil", () => {
  const bytes = files.reduce((sum, name) => sum + readFileSync(`src/ui/art/${name}`).length, 0);
  expect(bytes).toBeLessThan(400_000);
});
