import {
  BUILDINGS,
  CARD_IDS,
  CARDS,
  FACTION_IDS,
  MISSION_IDS,
  MISSIONS,
  RULES,
  TECH_BRANCHES,
  UNIT_TYPES,
  UNITS,
} from "../engine/index.ts";
import { Dialog } from "./Dialog.tsx";
import { Icon } from "./icons.tsx";
import {
  BUILDING_TEXT,
  CARD_TEXT,
  CHAMPION_TEXT,
  FACTION_TEXT,
  KIND_TEXT,
  LEVEL_TEXT,
  MISSION_TEXT,
  needText,
  resourceText,
  TECH_TEXT,
  techUnlock,
  UNIT_TEXT,
} from "./text.ts";

export function Rules({ onClose }: { onClose: () => void }) {
  return (
    <Dialog title="Cómo se juega" onClose={onClose} className="rules">
      <p>
        Gana quien tenga más <b>Dominio</b> al acabar la ronda en la que alguien llega a{" "}
        {RULES.dominionGoal}, o la ronda {RULES.maxRounds}.
      </p>
      <h3>Tu turno</h3>
      <p>
        Cosechas lo que dan tus sectores y robas una carta. Después haces {RULES.actionsPerTurn}{" "}
        acciones, repetidas o no:
      </p>
      <ul>
        <li>
          <b>Marchar.</b> Mueves tropas a un sector vecino. Un sector es tuyo hasta que otro lo
          pisa, aunque lo dejes vacío.
        </li>
        <li>
          <b>Invocar.</b> Compras tropas con almas en tu ciudadela o en un Portal. Caben{" "}
          {RULES.stackLimit} por sector.
        </li>
        <li>
          <b>Construir.</b> Levantas un edificio con azufre en un sector tuyo.
        </li>
        <li>
          <b>Mejorar.</b> Pagas azufre y subes a nivel II un edificio tuyo o un tipo de tropa.
        </li>
        <li>
          <b>Investigar.</b> Pagas azufre y subes un nivel en una rama de tecnología.
        </li>
        <li>
          <b>Cambiar una misión secreta</b> por otra.
        </li>
        <li>
          <b>Jugar un cataclismo.</b> Son las cartas que cambian el tablero.
        </li>
        <li>
          <b>Ofrenda.</b> Robas {RULES.offeringCards} cartas.
        </li>
      </ul>
      <p>
        Las cartas rápidas no gastan acción. En tu turno puedes quemar cualquier carta para ganar{" "}
        {RULES.burnGain} alma o {RULES.burnGain} azufre.
      </p>
      <p>
        La flecha junto a «Acabar turno» deshace tu última acción. No puede volver más atrás de una
        que tire dados, robe cartas o misiones, o descubra un sector.
      </p>
      <h3>El infierno gira</h3>
      <p>
        Al acabar la ronda gira el anillo que anuncia la rueda. Todo lo que hay en el anillo viaja
        con él, así que cambian tus vecinos.
      </p>
      <h3>Batalla</h3>
      <p>
        Cada bando suma el daño de sus tropas, un dado y como mucho una carta. Gana la suma mayor;
        el empate es de quien defiende.
      </p>
      <ul>
        <li>
          Quien pierde entierra la mitad de sus tropas, redondeando hacia arriba, y se retira. Caen
          primero las más débiles.
        </li>
        <li>
          Quien defiende suma el Bastión del sector y los de sus sectores vecinos. Si un giro los
          separa, pierde esa protección. Otro edificio del sector suma +{RULES.buildingDefense} por
          nivel si hay tropas. En un sector vacío y sin Bastión se entra sin batalla.
        </li>
        <li>Quien gana por {RULES.pyrrhicMargin} o menos pierde una tropa, nunca la última.</li>
      </ul>
      <h3>De dónde sale el Dominio</h3>
      <ul>
        <li>{RULES.throneDominion} en cada cosecha si tienes el Trono.</li>
        <li>
          Las misiones. Hay {RULES.publicMissions} públicas, para quien llegue antes, y cada demonio
          tiene {RULES.secretMissions} secretas. Cumplir una no gasta acción, y puedes cumplir{" "}
          {RULES.claimsPerTurn[0]} por turno.
        </li>
      </ul>
      <p>
        Las secretas se reponen en tu cosecha. Si en una ronda nadie cumple una pública, la más
        antigua deja sitio a otra.
      </p>
      <ul className="plain">
        {MISSION_IDS.map((id) => (
          <li key={id}>
            <span>
              <b>{MISSION_TEXT[id].name}.</b> {MISSION_TEXT[id].goal} Da {MISSIONS[id].dominion}.
            </span>
          </li>
        ))}
      </ul>
      <h3>Tecnología</h3>
      <p>
        Cada rama tiene tres niveles, que cuestan {RULES.techCost.join(", ")} azufre. Completar una
        abre tu unidad propia.
      </p>
      {TECH_BRANCHES.map((branch) => (
        <ul key={branch} className="plain">
          {([1, 2, 3] as const).map((level) => {
            const { name, detail } = techUnlock(branch, level, null);
            return (
              <li key={level}>
                <span>
                  <b>
                    {TECH_TEXT[branch].name} {LEVEL_TEXT[level]}: {name}.
                  </b>{" "}
                  {detail}
                </span>
              </li>
            );
          })}
        </ul>
      ))}
      <h3>Tropas</h3>
      <p>Las tropas de nivel II llevan un aro claro.</p>
      <ul className="plain">
        {UNIT_TYPES.filter((type) => type !== "champion").map((type) => (
          <li key={type}>
            <Icon name={type} size={24} />
            <span>
              <b>{UNIT_TEXT[type].name}.</b> Daño {UNITS[type].damage},{" "}
              {resourceText("souls", UNITS[type].cost)}. {UNIT_TEXT[type].note}
              {UNITS[type].tech && ` Necesita ${needText(UNITS[type].tech)}.`}
              {UNIT_TEXT[type].elite &&
                ` Nivel II, ${UNITS[type].training} azufre: ${UNIT_TEXT[type].elite}`}
            </span>
          </li>
        ))}
        {FACTION_IDS.map((id) => (
          <li key={id}>
            <Icon name={id} size={24} />
            <span>
              <b>
                {CHAMPION_TEXT[id].name}, de {FACTION_TEXT[id].name}.
              </b>{" "}
              Daño {UNITS.champion.damage}, {resourceText("souls", UNITS.champion.cost)}.{" "}
              {CHAMPION_TEXT[id].note} Solo puede haber una.
            </span>
          </li>
        ))}
      </ul>
      <h3>Edificios</h3>
      <p>
        Un edificio hace efecto en cuanto lo construyes. Además, salvo el Bastión, suma +
        {RULES.buildingDefense} por nivel al ejército que defiende su sector. Mejorarlo cuesta lo
        mismo que construirlo. Los especiales solo se levantan en su terreno. En el tablero, el
        nivel II se ve en amarillo.
      </p>
      <ul className="plain">
        {(Object.keys(BUILDING_TEXT) as (keyof typeof BUILDING_TEXT)[]).map((id) => (
          <li key={id}>
            <Icon name={id} size={24} />
            <span>
              <b>{BUILDING_TEXT[id].name}.</b> {BUILDINGS[id].cost} azufre.{" "}
              {BUILDINGS[id].tech && `Necesita ${needText(BUILDINGS[id].tech)}. `}
              {BUILDINGS[id].terrains && `Solo en: ${BUILDING_TEXT[id].place.toLowerCase()}. `}
              {BUILDING_TEXT[id].effects[0]} Nivel II: {BUILDING_TEXT[id].effects[1]}
            </span>
          </li>
        ))}
      </ul>
      <h3>Cartas</h3>
      <ul className="plain">
        {CARD_IDS.map((id) => (
          <li key={id}>
            <span>
              <b>{CARD_TEXT[id].name}.</b> {KIND_TEXT[CARDS[id].kind]},{" "}
              {resourceText(CARDS[id].resource, CARDS[id].cost)}. {CARD_TEXT[id].effect}
            </span>
          </li>
        ))}
      </ul>
      <button type="button" className="primary sticky" onClick={onClose}>
        Volver
      </button>
    </Dialog>
  );
}
