import { useState } from "react";
import {
  type Action,
  BUILDING_IDS,
  BUILDINGS,
  baseStrength,
  buildingFits,
  countUnits,
  type GameView,
  isDefended,
  noUnits,
  RULES,
  recruitCost,
  type Sector,
  UNIT_TYPES,
  UNITS,
  type Units,
  type UnitType,
  whyNot,
} from "../engine/index.ts";
import { Icon } from "./icons.tsx";
import {
  BUILDING_TEXT,
  playerName,
  RING_TEXT,
  resourceText,
  sectorName,
  terrainText,
  UNIT_TEXT,
} from "./text.ts";

function Stepper({
  type,
  value,
  max,
  onChange,
  note,
}: {
  type: UnitType;
  value: number;
  max: number;
  onChange: (value: number) => void;
  note: string;
}) {
  const { name } = UNIT_TEXT[type];
  return (
    <div className="stepper">
      <Icon name={type} size={26} />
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
  const mine = sector.owner === view.viewer;
  const active = mine && myTurn;
  const garrison = countUnits(sector.units);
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
            <b>{BUILDING_TEXT[sector.building].name}:</b> {BUILDING_TEXT[sector.building].effect}
          </>
        )}
        {defended && sector.home === null && (
          <>
            {" "}
            Defiende con <b>{baseStrength(view, "defense", sector.owner, sector.units, sector)}</b>{" "}
            más un dado.
          </>
        )}
      </p>

      {active && garrison > 0 && (
        <div className="group">
          <h3>Marchar</h3>
          <p>
            {view.actionsLeft === 0
              ? "No te quedan acciones."
              : canMarch
                ? "Elige las tropas y toca un sector iluminado."
                : "Estas tropas no llegan a ningún sector."}
          </p>
          {UNIT_TYPES.filter((type) => sector.units[type] > 0).map((type) => (
            <Stepper
              key={type}
              type={type}
              value={marching[type]}
              max={sector.units[type]}
              note={`Daño ${UNITS[type].damage}. Hay ${sector.units[type]}.`}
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
            {BUILDING_IDS.filter((id) => buildingFits(sector, id)).map((building) => {
              const action: Action = { type: "build", sector: sector.id, building };
              return (
                <button
                  key={building}
                  type="button"
                  disabled={whyNot(view, action) !== null}
                  onClick={() => onAction(action)}
                >
                  <Icon name={building} size={26} />
                  <span>
                    <b>{BUILDING_TEXT[building].name}</b>
                    <small>{BUILDING_TEXT[building].effect}</small>
                  </span>
                  <strong className="cost">
                    {BUILDINGS[building].cost} <Icon name="brimstone" size={16} />
                  </strong>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </section>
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
  const cost = recruitCost(view, view.viewer, units);
  const { souls } = view.players[view.viewer];
  const priceOf = (type: UnitType) => recruitCost(view, view.viewer, { ...noUnits(), [type]: 1 });
  const action: Action = { type: "recruit", sector: sector.id, units };
  const maxOf = (type: UnitType) =>
    countUnits(units) < room && cost + priceOf(type) <= souls ? units[type] + 1 : units[type];

  return (
    <div className="group">
      <h3>Invocar</h3>
      {room === 0 ? (
        <p>El sector está lleno: caben {RULES.stackLimit} tropas.</p>
      ) : (
        <>
          {UNIT_TYPES.map((type) => (
            <Stepper
              key={type}
              type={type}
              value={units[type]}
              max={maxOf(type)}
              note={`Daño ${UNITS[type].damage}. ${resourceText("souls", priceOf(type))}.`}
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
