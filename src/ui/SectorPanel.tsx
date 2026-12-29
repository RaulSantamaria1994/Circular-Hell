import { useState } from "react";
import {
  type Action,
  BUILDING_IDS,
  BUILDINGS,
  type BuildingId,
  baseStrength,
  buildingFits,
  countUnits,
  type FactionId,
  type GameView,
  hasTech,
  isDefended,
  noUnits,
  RULES,
  reachOf,
  recruitCost,
  recruitLimit,
  type Sector,
  UNIT_TYPES,
  type Units,
  type UnitType,
  whyNot,
} from "../engine/index.ts";
import { Icon, unitIcon } from "./icons.tsx";
import {
  BUILDING_TEXT,
  damageText,
  effectsOn,
  LEVEL_TEXT,
  needText,
  playerName,
  RING_TEXT,
  resourceText,
  sectorName,
  terrainText,
  unitText,
} from "./text.ts";

function Stepper({
  type,
  faction,
  value,
  max,
  onChange,
  note,
}: {
  type: UnitType;
  faction: FactionId;
  value: number;
  max: number;
  onChange: (value: number) => void;
  note: string;
}) {
  const { name } = unitText(type, faction);
  return (
    <div className="stepper">
      <Icon name={unitIcon(type, faction)} size={26} />
      <span>
        <b>{name}</b>
        <small>{note}</small>
      </span>
      <button
        type="button"
        aria-label={`Quitar ${name}`}
        disabled={value === 0}
        onClick={() => onChange(value - 1)}
      >
        −
      </button>
      <output aria-label={`${name}: ${value}`}>{value}</output>
      <button
        type="button"
        aria-label={`Añadir ${name}`}
        disabled={value >= max}
        onClick={() => onChange(value + 1)}
      >
        +
      </button>
    </div>
  );
}

interface SectorPanelProps {
  view: GameView;
  sector: Sector;
  myTurn: boolean;
  marching: Units;
  canMarch: boolean;
  onMarching: (units: Units) => void;
  onAction: (action: Action) => void;
  onClose: () => void;
}

export function SectorPanel(props: SectorPanelProps) {
  const { view, sector, myTurn, marching, canMarch, onMarching, onAction, onClose } = props;
  const player = view.players[view.viewer];
  const mine = sector.owner === view.viewer;
  const active = mine && myTurn;
  const garrison = countUnits(sector.units);
  const reach = reachOf(view, sector);
  const defended = isDefended(sector, view.viewer) || (mine && garrison > 0);
  const canRecruit = sector.terrain === "citadel" || sector.building === "portal";
  const canBuild = active && sector.terrain !== "citadel" && !sector.building;

  return (
    <section className="panel" aria-label="Sector elegido">
      <header>
        <h2>{sectorName(view, sector)}</h2>
        <button type="button" className="quiet" onClick={onClose}>
          Cerrar
        </button>
      </header>
      <p>
        {sector.ring > 0 && `En el ${RING_TEXT[sector.ring]}. `}
        {terrainText(sector)}
        {sector.owner !== null && sector.home === null && (
          <> Es de {playerName(view, sector.owner)}.</>
        )}
        {sector.building && (
          <>
            {" "}
            <b>
              {BUILDING_TEXT[sector.building].name}, nivel {LEVEL_TEXT[sector.level]}:
            </b>{" "}
            {BUILDING_TEXT[sector.building].effects[sector.level - 1]}
          </>
        )}
        {defended && sector.home === null && (
          <>
            {" "}
            Defiende con <b>{baseStrength(view, "defense", sector.owner, sector.units, sector)}</b>{" "}
            más un dado{reach > 0 && `, contando +${reach} de los Bastiones vecinos`}.
          </>
        )}
      </p>
      {effectsOn(view, sector).map((text) => (
        <p key={text} className="effect">
          {text}
        </p>
      ))}

      {active && garrison > 0 && (
        <div className="group">
          <h3>Marchar</h3>
          <p>
            {canMarch
              ? "Elige las tropas y toca un sector iluminado."
              : view.actionsLeft === 0
                ? "No te quedan acciones."
                : "Estas tropas no llegan a ningún sector."}
          </p>
          {UNIT_TYPES.filter((type) => sector.units[type] > 0).map((type) => (
            <Stepper
              key={type}
              type={type}
              faction={player.faction}
              value={marching[type]}
              max={sector.units[type]}
              note={`Daño ${damageText(type, player)}. Hay ${sector.units[type]}.`}
              onChange={(value) => onMarching({ ...marching, [type]: value })}
            />
          ))}
        </div>
      )}
      {active && canRecruit && (
        <Recruit key={`${garrison}`} view={view} sector={sector} onAction={onAction} />
      )}
      {canBuild && (
        <div className="group">
          <h3>Construir</h3>
          <div className="choices">
            {BUILDING_IDS.filter((id) => buildingFits(sector, id))
              .sort((a, b) => Number(BUILDINGS[b].special) - Number(BUILDINGS[a].special))
              .map((building) => (
                <BuildButton
                  key={building}
                  view={view}
                  action={{ type: "build", sector: sector.id, building }}
                  building={building}
                  level={1}
                  onAction={onAction}
                />
              ))}
          </div>
        </div>
      )}
      {active && sector.building && sector.level < 2 && (
        <div className="group">
          <h3>Mejorar</h3>
          <div className="choices">
            <BuildButton
              view={view}
              action={{ type: "improve", sector: sector.id }}
              building={sector.building}
              level={2}
              onAction={onAction}
            />
          </div>
        </div>
      )}
    </section>
  );
}

function BuildButton({
  view,
  action,
  building,
  level,
  onAction,
}: {
  view: GameView;
  action: Action;
  building: BuildingId;
  level: 1 | 2;
  onAction: (action: Action) => void;
}) {
  const { name, effects } = BUILDING_TEXT[building];
  const problem = whyNot(view, action);
  const { tech } = BUILDINGS[building];
  const locked = action.type === "build" && !hasTech(view.players[view.viewer], tech);
  return (
    <button
      type="button"
      className={BUILDINGS[building].special ? "special" : undefined}
      disabled={problem !== null}
      title={problem ?? undefined}
      onClick={() => onAction(action)}
    >
      <Icon name={building} size={26} />
      <span>
        <b>{level > 1 ? `${name}, nivel II` : name}</b>
        <small>
          {locked && tech && <em>Necesita {needText(tech)}. </em>}
          {effects[level - 1]}
        </small>
      </span>
      <strong className="cost">
        {BUILDINGS[building].cost} <Icon name="brimstone" size={16} />
      </strong>
    </button>
  );
}

function Recruit({
  view,
  sector,
  onAction,
}: {
  view: GameView;
  sector: Sector;
  onAction: (action: Action) => void;
}) {
  const [units, setUnits] = useState<Units>(noUnits);
  const room = RULES.stackLimit - countUnits(sector.units);
  const cost = recruitCost(sector, units);
  const player = view.players[view.viewer];
  const priceOf = (type: UnitType) => recruitCost(sector, { ...noUnits(), [type]: 1 });
  const action: Action = { type: "recruit", sector: sector.id, units };
  const maxOf = (type: UnitType) =>
    countUnits(units) < room &&
    cost + priceOf(type) <= player.souls &&
    units[type] < recruitLimit(view, player, type)
      ? units[type] + 1
      : units[type];

  return (
    <div className="group">
      <h3>Invocar</h3>
      {room === 0 ? (
        <p>El sector está lleno: caben {RULES.stackLimit} tropas.</p>
      ) : (
        <>
          {UNIT_TYPES.filter((type) => recruitLimit(view, player, type) > 0).map((type) => (
            <Stepper
              key={type}
              type={type}
              faction={player.faction}
              value={units[type]}
              max={maxOf(type)}
              note={`Daño ${damageText(type, player)}. ${resourceText("souls", priceOf(type))}.`}
              onChange={(value) => setUnits({ ...units, [type]: value })}
            />
          ))}
          <button
            type="button"
            className="primary"
            disabled={whyNot(view, action) !== null}
            onClick={() => onAction(action)}
          >
            {countUnits(units) === 0
              ? "Elige tropas"
              : view.actionsLeft === 0
                ? "Sin acciones"
                : `Invocar por ${resourceText("souls", cost)}`}
          </button>
        </>
      )}
    </div>
  );
}
