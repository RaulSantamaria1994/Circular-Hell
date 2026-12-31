import { readdirSync, readFileSync } from "node:fs";
import { expect, it } from "vitest";

const files = readdirSync("src/ui/art");
const credits = readFileSync("docs/CREDITOS.md", "utf8");

it("cada imagen dice de dónde sale, y no se nombra ninguna que no esté", () => {
  const named = [...credits.matchAll(/`([\w-]+\.webp)`/g)].map(([, name]) => name);
  expect(named.toSorted()).toEqual(files.toSorted());
});

it("las imágenes no hacen lento el juego en un móvil", () => {
  const bytes = files.reduce((sum, name) => sum + readFileSync(`src/ui/art/${name}`).length, 0);
  expect(bytes).toBeLessThan(400_000);
});
