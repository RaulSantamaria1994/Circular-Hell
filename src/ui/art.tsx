import type { BuildingId, CardId, FactionId, PowerId, SinId, UnitType } from "../engine/index.ts";
import baal from "./art/baal.webp";
import baalFace from "./art/baal-face.webp";
import belcebu from "./art/belcebu.webp";
import belcebuFace from "./art/belcebu-face.webp";
import colossus from "./art/colossus.webp";
import hound from "./art/hound.webp";
import imp from "./art/imp.webp";
import leviatan from "./art/leviatan.webp";
import leviatanFace from "./art/leviatan-face.webp";
import mammon from "./art/mammon.webp";
import mammonFace from "./art/mammon-face.webp";

/**
 * Grabados antiguos de dominio público, solo la tinta sobre fondo transparente.
 * De dónde sale cada uno: `docs/CREDITOS.md`.
 */
const FULL: Record<FactionId, string> = { baal, mammon, belcebu, leviatan };
const FACES: Record<FactionId, string> = {
  baal: baalFace,
  mammon: mammonFace,
  belcebu: belcebuFace,
  leviatan: leviatanFace,
};
export const UNIT_ART: Record<UnitType, string> = { imp, hound, colossus };

/** Los demás grabados: cada fichero se llama como lo que ilustra. Que no falte ninguno lo mira `tests/art.test.ts`. */
const files = import.meta.glob<string>("./art/{cards,sins,powers,buildings}/*.webp", {
  eager: true,
  import: "default",
});
export const ART = {
  imps: imp,
  colossi: colossus,
  hounds: hound,
  ...Object.fromEntries(
    Object.entries(files).map(([path, src]) => [path.replace(/^.*\/|\.webp$/g, ""), src]),
  ),
} as Record<CardId | SinId | PowerId | BuildingId, string>;

/** El grabado de una carta, un pecado, un poder o un edificio. Va siempre junto a su nombre. */
export const Engraving = ({ of }: { of: keyof typeof ART }) => (
  <img className="engraving" src={ART[of]} alt="" loading="lazy" />
);

/** El grabado entero de un demonio. Va siempre junto a su nombre, así que no se lee en voz alta. */
export const Portrait = ({ faction }: { faction: FactionId }) => (
  <img className="portrait" src={FULL[faction]} alt="" />
);

/** Solo la cara, para tamaños pequeños. */
export const DemonFace = ({ faction }: { faction: FactionId }) => (
  <img className="portrait face-only" src={FACES[faction]} alt="" />
);
