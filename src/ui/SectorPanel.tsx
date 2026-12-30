import { useState } from "react";
import {
  type Action,
  actionCost,
  BUILDING_IDS,
  BUILDINGS,
  type BuildingId,
  buildingFits,
  countUnits,
  type GameView,
  hasTech,
  noUnits,
  RULES,
  recruitCost,
  type Sector,
  UNIT_TYPES,
  type Units,
  type UnitType,
  whyNot,
} from "../engine/index.ts";
import { Notes, Why } from "./HelpPanel.tsx";
import { sectorNotes, sharedReason } from "./help.ts";
import { Icon } from "./icons.tsx";
import { Free } from "./Sins.tsx";
import { BUILDING_TEXT, effectsOn, needText, resourceText, sectorName, UNIT_TEXT } from "./text.ts";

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
  // La primera marcha del turno puede ser gratis.
  const march: Action = { type: "march", from: sector.id, to: sector.id, units: marching };
  const marchCost = actionCost(view, march);
  const canRecruit = sector.terrain === "citadel" || sector.building === "portal";
  const canBuild = active && sector.terrain !== "citadel" && !sector.building;
  const buildings = BUILDING_IDS.filter((id) => buildingFits(sector, id)).sort(
    (a, b) => Number(BUILDINGS[b].special) - Number(BUILDINGS[a].special),
  );
  const shared = sharedReason(
    buildings
      .filter((id) => hasTech(view.players[view.viewer], BUILDINGS[id].tech))
      .map((building) => whyNot(view, { type: "build", sector: sector.id, building })),
  );

  return (
    <section className="panel" aria-label="Sector elegido">
      <header>
        <h2>{sectorName(view, sector)}</h2>
        <button type="button" className="quiet" onClick={onClose}>
          Cerrar
        </button>
      </header>
      {effectsOn(view, sector).map((text) => (
        <p key={text} className="effect">
          {text}
        </p>
      ))}

      {active && garrison > 0 && (
        <div className="group">
          <h3>Marchar</h3>
          <Free view={view} action={march} />
          {canMarch ? (
            <p>Elige las tropas y toca un sector iluminado.</p>
          ) : (
            <Why>
              {view.actionsLeft < marchCost
                ? "No te quedan acciones."
                : countUnits(marching) === 0
                  ? "Elige qué tropas marchan."
                  : "Estas tropas no llegan a ningún sector."}
            </Why>
          )}
          {UNIT_TYPES.filter((type) => sector.units[type] > 0).map((type) => (
            <Stepper
              key={type}
              type={type}
              value={marching[type]}
              max={sector.units[type]}
              note={`Dado ${UNIT_TEXT[type].die}. Hay ${sector.units[type]}.`}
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
          <Free view={view} action={{ type: "build", sector: sector.id, building: "mine" }} />
          <Why>{shared}</Why>
          <div className="choices">
            {buildings.map((building) => (
              <BuildButton
                key={building}
                view={view}
                action={{ type: "build", sector: sector.id, building }}
                building={building}
                level={1}
                told={shared}
                onAction={onAction}
              />
            ))}
          </div>
        </div>
      )}
      {active && sector.building && sector.level < 2 && (
        <div className="group">
          <h3>Mejorar</h3>
          <Free view={view} action={{ type: "improve", sector: sector.id }} />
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
      {/* En lo tuyo, primero lo que puedes hacer. */}
      {active && <h3>Qué hay aquí</h3>}
      <Notes key={sector.id} notes={sectorNotes(view, sector)} />
    </section>
  );
}

function BuildButton({
  view,
  action,
  building,
  level,
  told = null,
  onAction,
}: {
  view: GameView;
  action: Action;
  building: BuildingId;
  level: 1 | 2;
  /** El motivo que ya se lee encima de todos los botones. */
  told?: string | null;
  onAction: (action: Action) => void;
}) {
  const { name, effects } = BUILDING_TEXT[building];
  const problem = whyNot(view, action);
  const { tech } = BUILDINGS[building];
  const locked = action.type === "build" && !hasTech(view.players[view.viewer], tech);
  const reason = locked && tech ? `Necesita ${needText(tech)}.` : problem;
  return (
    <button
      type="button"
      className={BUILDINGS[building].special ? "special" : undefined}
      disabled={problem !== null}
      onClick={() => onAction(action)}
    >
      <Icon name={building} size={26} />
      <span>
        <b>{level > 1 ? `${name}, nivel II` : name}</b>
        <small>
          {reason && reason !== told && <em>{reason} </em>}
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
    countUnits(units) < room && cost + priceOf(type) <= player.souls
      ? units[type] + 1
      : units[type];

  const full = countUnits(units) >= room;
  const stuck = UNIT_TYPES.every((type) => maxOf(type) === units[type]);

  return (
    <div className="group">
      <h3>Invocar</h3>
      <Free view={view} action={action} />
      {room === 0 ? (
        <Why>{`El sector está lleno: caben ${RULES.stackLimit} tropas.`}</Why>
      ) : (
        <>
          {UNIT_TYPES.map((type) => (
            <Stepper
              key={type}
              type={type}
              value={units[type]}
              max={maxOf(type)}
              note={`${resourceText("souls", priceOf(type))}. ${UNIT_TEXT[type].note}`}
              onChange={(value) => setUnits({ ...units, [type]: value })}
            />
          ))}
          <Why>
            {!stuck
              ? null
              : full
                ? `No caben más: en un sector caben ${RULES.stackLimit} tropas.`
                : "Te faltan almas para invocar más tropas."}
          </Why>
          <button
            type="button"
            className="primary"
            disabled={whyNot(view, action) !== null}
            onClick={() => onAction(action)}
          >
            {view.actionsLeft < actionCost(view, action)
              ? "Sin acciones"
              : countUnits(units) === 0
                ? "Elige tropas"
                : `Invocar por ${resourceText("souls", cost)}`}
          </button>
        </>
      )}
    </div>
  );
}
