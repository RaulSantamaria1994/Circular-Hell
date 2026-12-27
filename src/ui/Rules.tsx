import { BUILDINGS, CARD_IDS, CARDS, RULES, UNIT_TYPES, UNITS } from "../engine/index.ts";
import { Dialog } from "./Dialog.tsx";
import { Icon } from "./icons.tsx";
import { BUILDING_TEXT, CARD_TEXT, KIND_TEXT, resourceText, UNIT_TEXT } from "./text.ts";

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
        <li>Quien gana por {RULES.pyrrhicMargin} o menos pierde una tropa, nunca la última.</li>
      </ul>
      <h3>De dónde sale el Dominio</h3>
      <ul>
        <li>{RULES.battleDominion} por cada ataque que ganas a otro demonio.</li>
        <li>{RULES.throneDominion} en cada cosecha si tienes el Trono.</li>
        <li>El Altar, el Coliseo y el Pandemónium dan más. Las cartas no dan Dominio.</li>
      </ul>
      <h3>Tropas</h3>
      <p>Las tropas de nivel II llevan un aro claro.</p>
      <ul className="plain">
        {UNIT_TYPES.map((type) => (
          <li key={type}>
            <Icon name={type} size={24} />
            <span>
              <b>{UNIT_TEXT[type].name}.</b> Daño {UNITS[type].damage},{" "}
              {resourceText("souls", UNITS[type].cost)}. {UNIT_TEXT[type].note} Nivel II,{" "}
              {UNITS[type].training} azufre: {UNIT_TEXT[type].elite}
            </span>
          </li>
        ))}
      </ul>
      <h3>Edificios</h3>
      <p>
        Mejorar un edificio cuesta lo mismo que construirlo. Los especiales solo se levantan en su
        terreno. En el tablero, el nivel II se ve en amarillo.
      </p>
      <ul className="plain">
        {(Object.keys(BUILDING_TEXT) as (keyof typeof BUILDING_TEXT)[]).map((id) => (
          <li key={id}>
            <Icon name={id} size={24} />
            <span>
              <b>{BUILDING_TEXT[id].name}.</b> {BUILDINGS[id].cost} azufre.{" "}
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
