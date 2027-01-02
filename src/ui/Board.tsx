import type { CSSProperties, KeyboardEvent } from "react";
import {
  countUnits,
  type Effect,
  eliteOf,
  type GameView,
  type Player,
  RING_SIZES,
  type Ring,
  type Sector,
  UNIT_TYPES,
  type UnitType,
} from "../engine/index.ts";
import { UNIT_ART } from "./art.tsx";
import { arcOf, placeOf, point, RADII, SHRINK, siegeOf, tokenPlace } from "./boardLayout.ts";
import { type IconName, iconPath } from "./icons.tsx";
import { FLIGHT, type Show } from "./motion.ts";
import { BUILDING_TEXT, effectsOn, LEVEL_TEXT, playerName, sectorName, unitsText } from "./text.ts";

const GAP = 3;

/** Cuánto se desvía una línea de la recta. Es siempre igual: nada se mueve al volver a dibujar. */
const tremor = (seed: number, step: number) =>
  1.7 * Math.sin(seed * 12.9 + step * 0.35) + 0.8 * Math.sin(seed * 4.7 + step * 0.9);

/** Puntos de un arco trazado a pulso, sin las esquinas. */
function penArc(radius: number, from: number, to: number, seed: number) {
  const steps = Math.max(6, Math.round((Math.abs(to - from) * radius) / 480));
  return Array.from({ length: steps - 1 }, (_, i) =>
    point(radius + tremor(seed, i), from + ((to - from) * (i + 1)) / steps),
  );
}

const pen = (points: (readonly [number, number])[]) =>
  `M${points.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join("L")}Z`;

/** Un sector como lo cortaría un grabador: entre dos vecinos la tinta es más gruesa o más fina. */
function wedge(inner: number, outer: number, [start, end]: [number, number], seed: number): string {
  const pad = (radius: number) => ((GAP / radius) * 180) / Math.PI;
  const middle = (inner + outer) / 2;
  const side = (degrees: number, step: number) =>
    point(middle, degrees + ((tremor(seed, step) / middle) * 180) / Math.PI);
  return pen([
    point(outer, start + pad(outer)),
    ...penArc(outer, start + pad(outer), end - pad(outer), seed),
    point(outer, end - pad(outer)),
    side(end - pad(middle), 7),
    point(inner, end - pad(inner)),
    ...penArc(inner, end - pad(inner), start + pad(inner), seed + 0.5),
    point(inner, start + pad(inner)),
    side(start + pad(middle), 11),
  ]);
}

const rimArc = (radius: number, [start, end]: [number, number]) =>
  `M${point(radius, start + 1.6)}A${radius} ${radius} 0 0 1 ${point(radius, end - 1.6)}`;

function Glyph({ name, x, y, size, className }: Placed & { name: IconName }) {
  return (
    <path
      className={className}
      d={iconPath(name)}
      fillRule="evenodd"
      transform={`translate(${x - size / 2} ${y - size / 2}) scale(${size / 24})`}
    />
  );
}
interface Placed {
  x: number;
  y: number;
  size: number;
  className?: string;
}

/** Una ficha de tropas, con cuántas son si hay más de una. */
function Token({ type, count, owner }: { type: UnitType; count: number; owner: Player | null }) {
  const elite = owner && eliteOf(owner).includes(type) ? " elite" : "";
  return (
    <g className={`token ${type} of-${owner?.faction}${elite}`}>
      <circle r="33" />
      <image
        href={UNIT_ART[type]}
        x="-30"
        y="-30"
        width="60"
        height="60"
        preserveAspectRatio="xMidYMid slice"
      />
      {count > 1 && (
        <g transform="translate(24 22)">
          <circle className="token-badge" r="18" />
          <text className="token-count" y="10">
            {count}
          </text>
        </g>
      )}
    </g>
  );
}

/** El momento en que le toca moverse a algo, para la hoja de estilos. */
const since = (at: number) => ({ "--at": `${at}ms` }) as CSSProperties;

/**
 * Contenido de un sector, siempre derecho. A los lados del tablero la cuña es alta y estrecha,
 * así que las piezas se apilan en columna. Las tropas van en la parte ancha, la de fuera: arriba en
 * la mitad de arriba del tablero y abajo en la de abajo (`low`).
 */
function SectorContent({
  sector,
  owner,
  tall,
  low,
  lean,
  shows,
}: {
  sector: Sector;
  owner: Player | null;
  tall: boolean;
  low: boolean;
  /** Cuánto se aparta hacia fuera la fila de dentro, que en diagonal es la estrecha. */
  lean: number;
  shows: Show[];
}) {
  const troops = UNIT_TYPES.filter((type) => sector.units[type] > 0);
  const { building, guardian, terrain, revealed } = sector;
  const army = troops.length > 0;
  const stacked = tall && army;
  const flipped = shows.findLast((show) => show.flipped.has(sector.id));
  const built = shows.findLast((show) => show.built.has(sector.id));
  const side = low ? -1 : 1;
  const shift = army ? lean : 0;
  const [terrainX, terrainY] = stacked
    ? [33, building ? -34 : 0]
    : tall
      ? [0, building ? -30 : 0]
      : [(building ? -30 : 0) + shift, army ? 38 * side : 0];
  const [buildingX, buildingY] = tall ? [stacked ? 33 : 0, 38] : [42 + shift, army ? 38 * side : 0];

  return (
    <>
      {/* Al revés, para que la siguiente ficha no tape el número de la anterior. */}
      {troops.toReversed().map((type) => {
        const [x, y] = tokenPlace(troops, type, tall, low);
        const arrival = shows.findLast(({ landing }) =>
          landing.get(sector.id)?.types.includes(type),
        );
        return (
          <g key={type} transform={`translate(${x} ${y})`}>
            {/* Otra clave vuelve a empezar la animación. */}
            <g
              key={arrival?.id}
              className={arrival && "landing"}
              style={arrival && since(arrival.landing.get(sector.id)?.at ?? 0)}
            >
              <Token type={type} count={sector.units[type]} owner={owner} />
            </g>
          </g>
        );
      })}
      <g transform={`translate(${terrainX} ${terrainY})`}>
        <g
          key={flipped?.id}
          className={flipped && "turned"}
          style={flipped && since(flipped.flipped.get(sector.id) ?? 0)}
        >
          {!revealed && <Glyph name="unknown" x={0} y={0} size={46} className="unknown" />}
          {terrain === "throne" && <Glyph name="throne" x={0} y={guardian ? -28 : 0} size={60} />}
          {terrain === "citadel" && <Glyph name="citadel" x={0} y={0} size={44} />}
          {terrain !== null &&
            terrain !== "throne" &&
            terrain !== "citadel" &&
            (stacked ? (
              <>
                <Glyph name={terrain} x={0} y={-20} size={40} />
                <text y="36">{sector.yield}</text>
              </>
            ) : (
              <g transform={`translate(0 ${guardian ? 24 : 0})`}>
                <Glyph name={terrain} x={-16} y={0} size={42} />
                <text x="20" y="13">
                  {sector.yield}
                </text>
              </g>
            ))}
          {guardian > 0 && (
            <g transform={`translate(0 ${terrain === "throne" ? 26 : -24})`}>
              <Glyph name="guardian" x={-20} y={0} size={42} />
              <text x="20" y="14">
                {guardian}
              </text>
            </g>
          )}
        </g>
      </g>
      {building && (
        <g
          transform={`translate(${buildingX} ${buildingY})`}
          className={`building level-${sector.level}`}
        >
          <g key={built?.id} className={built && "stamp"}>
            <rect x="-25" y="-25" width="50" height="50" rx="5" />
            <Glyph name={building} x={0} y={0} size={40} />
          </g>
        </g>
      )}
    </>
  );
}

const effectKey = (effect: Effect) =>
  `${effect.card}-${"ring" in effect ? effect.ring : "sector" in effect ? effect.sector : effect.sectors.join("-")}-${effect.player}`;

/** Lo que una carta en curso cambia en el tablero, con el color de quien la jugó. */
function EffectMark({
  view,
  effect,
  preview,
}: Pick<BoardProps, "view" | "preview"> & { effect: Effect }) {
  const turn = (ring: Ring) => (view.rotation[ring] + (preview.get(ring) ?? 0)) * 45;
  const heading = (sector: Sector) => {
    const [start, end] = arcOf(sector);
    return (start + end) / 2 + turn(sector.ring);
  };
  const badge = ([x, y]: readonly [number, number]) => (
    <g
      className={`badge of-${view.players[effect.player].faction}`}
      transform={`translate(${x} ${y})`}
    >
      <circle r="27" />
      <Glyph name={effect.card} x={0} y={0} size={34} />
    </g>
  );
  if ("ring" in effect) {
    const [inner, outer] = RADII[effect.ring];
    const middle = (inner + outer) / 2;
    return (
      <>
        {effect.card === "anchor" ? (
          [inner, outer].map((radius) => <circle key={radius} className="hold" r={radius} />)
        ) : (
          <circle className="shade" r={middle} strokeWidth={outer - inner} />
        )}
        {/* Entre dos sectores, y cada carta en un lado del anillo para que no se tapen. */}
        {badge(point(middle, (effect.card === "anchor" ? 67.5 : 247.5) + turn(effect.ring)))}
      </>
    );
  }
  if ("sector" in effect) {
    const sector = view.sectors[effect.sector];
    if (sector.ring === 0) return badge([0, -62]);
    // En la esquina interior, donde no hay ni números ni tropas.
    const radius = RADII[sector.ring][0] + 30;
    const half = 180 / RING_SIZES[sector.ring];
    return badge(point(radius, heading(sector) - half + 2000 / radius));
  }
  const [from, to] = effect.sectors.toSorted((a, b) => a - b).map((id) => view.sectors[id]);
  // Por el lado corto: de -180 a 180 grados.
  const sweep = ((((heading(to) - heading(from)) % 360) + 540) % 360) - 180;
  if (Math.abs(sweep) > 360 / RING_SIZES[Math.min(from.ring, to.ring) as Ring]) {
    // Lejos uno de otro: por el borde de su anillo, para no tapar los sectores que quedan en medio.
    const ring = Math.max(from.ring, to.ring) as Ring;
    const inner = RADII[ring][0];
    const radius = inner - GAP;
    const [start, end] = [point(radius, heading(from)), point(radius, heading(to))];
    const arc = `M${start}A${radius} ${radius} 0 0 ${sweep > 0 ? 1 : 0} ${end}`;
    // Entre dos sectores, donde no hay piezas: cada carta en un extremo y al lado de la Tregua.
    const corner = (Math.sign(sweep) * 180) / RING_SIZES[ring];
    const border = effect.card === "bridge" ? heading(from) + corner : heading(to) - corner;
    return (
      <g className={effect.card}>
        <path className="link" d={arc} />
        <path className="link" d={arc} />
        {badge(point(inner + 14, border - 700 / inner))}
      </g>
    );
  }
  const [[ax, ay], [bx, by]] = [from, to].map((sector) => {
    const [inner, outer] = RADII[sector.ring];
    return sector.ring === 0 ? ([0, 0] as const) : point((inner + outer) / 2, heading(sector));
  });
  const [x, y] = [(ax + bx) / 2, (ay + by) / 2];
  // La línea no llega al centro de los sectores, para no tapar lo que hay en ellos.
  const length = Math.hypot(bx - ax, by - ay);
  const reach = 1 - Math.min(120, length * 0.6) / length;
  const line = {
    x1: x + (ax - x) * reach,
    y1: y + (ay - y) * reach,
    x2: x + (bx - x) * reach,
    y2: y + (by - y) * reach,
  };
  return (
    <g className={effect.card}>
      <line className="link" {...line} />
      <line className="link" {...line} />
      {badge([x, y])}
    </g>
  );
}

export interface BoardProps {
  view: GameView;
  selected: number | null;
  /** Sectores que se pueden tocar como destino, con su rótulo si lo tienen. */
  targets: Map<number, string>;
  /** Sectores que la guía pide tocar. */
  hints?: number[];
  /** Pasos de cada anillo que se enseñan antes de confirmar un giro. */
  preview: Map<number, number>;
  /** Lo que se está moviendo. */
  shows?: Show[];
  /** Algo tapa el tablero, y lo que ha pasado se enseñará después. */
  covered?: boolean;
  onPick?: (sector: number) => void;
}

/** Las fichas en movimiento, y las tropas que atacan mientras dura su batalla. */
function Pieces({ view, shows, covered }: { view: GameView; shows: Show[]; covered: boolean }) {
  const { battle, active } = view;
  const arrival = shows.findLast(({ siege }) => siege);
  const attackers = UNIT_TYPES.filter((type) => battle && battle.units[type] > 0);
  return (
    // biome-ignore lint/a11y/noAriaHiddenOnFocusable: un grupo sin `tabIndex` no recibe el foco.
    <g className="pieces" aria-hidden="true">
      {battle && (
        // Tapadas, esperan sin verse: puede que aún no se haya enseñado cómo llegan.
        <g
          key={arrival?.id}
          className={arrival && "landing"}
          style={since(FLIGHT)}
          visibility={covered ? "hidden" : undefined}
        >
          {attackers.map((type) => (
            <g
              key={type}
              transform={`translate(${siegeOf(view, battle.from, battle.to, attackers, type)}) scale(${SHRINK})`}
            >
              <Token type={type} count={battle.units[type]} owner={view.players[active]} />
            </g>
          ))}
        </g>
      )}
      {shows.flatMap(({ id, moving }) =>
        moving.map(({ player, unit, count, from, to, at }, i) => {
          const [endX, endY] = to ?? from;
          const path = {
            "--x": `${from[0]}px`,
            "--y": `${from[1]}px`,
            "--to-x": `${endX}px`,
            "--to-y": `${endY}px`,
            ...since(at),
          } as CSSProperties;
          return (
            <g key={`${id}-${i}`} className={to ? "flight" : "fall"} style={path}>
              {unit ? (
                <Token
                  type={unit}
                  count={count}
                  owner={player === null ? null : view.players[player]}
                />
              ) : (
                <Glyph name="guardian" x={0} y={0} size={60} />
              )}
            </g>
          );
        }),
      )}
    </g>
  );
}

export function Board({
  view,
  selected,
  targets,
  hints = [],
  preview,
  shows = [],
  covered = false,
  onPick,
}: BoardProps) {
  const label = (sector: Sector) => {
    const parts = [sectorName(view, sector)];
    if (sector.owner !== null && sector.home === null)
      parts.push(`de ${playerName(view, sector.owner)}`);
    if (sector.building)
      parts.push(`${BUILDING_TEXT[sector.building].name}, nivel ${LEVEL_TEXT[sector.level]}`);
    if (countUnits(sector.units) > 0) parts.push(unitsText(sector.units));
    if (sector.guardian > 0) parts.push(`guardián de fuerza ${sector.guardian}`);
    parts.push(...effectsOn(view, sector).map((text) => text.replace(/\.$/, "")));
    const target = targets.get(sector.id);
    if (target !== undefined) parts.push(target ? `atacar, ${target}` : "destino posible");
    return parts.join(", ");
  };

  return (
    <svg className="board" viewBox="-500 -500 1000 1000" aria-label="Tablero">
      <defs>
        <clipPath id="coin">
          <circle r="31" />
        </clipPath>
        <pattern
          id="hatch"
          width="9"
          height="9"
          patternUnits="userSpaceOnUse"
          patternTransform="rotate(38)"
        >
          <path d="M0 2.5H9M0 7H5" />
        </pattern>
        <pattern
          id="dusk"
          width="22"
          height="22"
          patternUnits="userSpaceOnUse"
          patternTransform="rotate(-52)"
        >
          <rect width="22" height="22" />
          <path d="M0 11H22" />
        </pattern>
      </defs>
      <circle className="board-bed" r="497" />
      {([3, 2, 1, 0] as const).map((ring) => {
        const steps = view.rotation[ring] + (preview.get(ring) ?? 0);
        const spin = { "--spin": `${steps * 45}deg` } as CSSProperties;
        return (
          <g key={ring} className={preview.has(ring) ? "ring previewed" : "ring"} style={spin}>
            {view.sectors
              .filter((sector) => sector.ring === ring)
              .map((sector) => {
                const arc = arcOf(sector);
                const [inner, outer] = RADII[ring];
                // El grupo del anillo ya está girado: aquí, el sitio sin girar.
                const [x, y] = placeOf(sector, 0).center;
                const { sine, tall, low } = placeOf(sector, steps);
                const owner = sector.owner === null ? null : view.players[sector.owner];
                const faction = owner?.faction;
                const target = targets.get(sector.id);
                const flipped = shows.findLast((show) => show.flipped.has(sector.id));
                const taken = shows.findLast((show) => show.taken.has(sector.id));
                const classes = [
                  "sector",
                  `depth-${ring}`,
                  faction && `owned of-${faction}`,
                  sector.id === selected && "selected",
                  target !== undefined && "target",
                  target && "attack",
                  hints.includes(sector.id) && "hint",
                  taken && "taken",
                ];
                return (
                  // biome-ignore lint/a11y/useSemanticElements: un <button> no cabe dentro de un SVG.
                  <g
                    key={sector.id}
                    className={classes.filter(Boolean).join(" ")}
                    role="button"
                    tabIndex={0}
                    aria-label={label(sector)}
                    aria-pressed={sector.id === selected}
                    data-sector={sector.id}
                    style={taken && since(taken.taken.get(sector.id) ?? 0)}
                    onClick={() => onPick?.(sector.id)}
                    onKeyDown={(event: KeyboardEvent) => {
                      if (event.key !== "Enter" && event.key !== " ") return;
                      event.preventDefault();
                      onPick?.(sector.id);
                    }}
                  >
                    {ring === 0 ? (
                      <path className="face" d={pen(penArc(outer, 0, 360, 0.3))} />
                    ) : (
                      <path className="face" d={wedge(inner, outer, arc, sector.id)} />
                    )}
                    {(!sector.revealed || flipped) && (
                      <path
                        key={flipped?.id}
                        className={flipped ? "veil lifted" : "veil"}
                        style={flipped && since(flipped.flipped.get(sector.id) ?? 0)}
                        d={wedge(inner, outer, arc, sector.id)}
                      />
                    )}
                    {faction && ring > 0 && (
                      <path key={taken?.id} className="rim" d={rimArc(outer - 7, arc)} />
                    )}
                    <g
                      className="upright"
                      style={{ "--x": `${x}px`, "--y": `${y}px` } as CSSProperties}
                    >
                      <g transform={ring === 0 ? undefined : `scale(${SHRINK})`}>
                        <SectorContent
                          sector={sector}
                          owner={owner}
                          tall={tall}
                          low={low}
                          shows={shows}
                          lean={ring > 1 ? sine * 34 : 0}
                        />
                      </g>
                      {target && (
                        <g className="odds" transform={`translate(0 ${ring === 0 ? 72 : 44})`}>
                          <rect x="-48" y="-25" width="96" height="46" rx="23" />
                          <text y="11">{target}</text>
                        </g>
                      )}
                    </g>
                  </g>
                );
              })}
          </g>
        );
      })}
      <g className="effects">
        {/* Los Eclipses debajo, para que no oscurezcan las demás marcas. */}
        {view.effects
          .toSorted((a, b) => Number(b.card === "eclipse") - Number(a.card === "eclipse"))
          .map((effect) => (
            <EffectMark key={effectKey(effect)} view={view} effect={effect} preview={preview} />
          ))}
      </g>
      <Pieces view={view} shows={shows} covered={covered} />
    </svg>
  );
}
