import {
  BUILDINGS,
  CARD_IDS,
  CARDS,
  faceOf,
  MISSION_IDS,
  MISSIONS,
  RULES,
  TACTIC_IDS,
  TACTICS,
  TACTICS_HAND,
  TECH_BRANCHES,
  UNIT_TYPES,
  UNITS,
  type UnitType,
} from "../engine/index.ts";
import {
  BEATS_TEXT,
  killsText,
  needsText,
  STANCE_TEXT,
  TACTIC_TEXT,
  VERSION_TEXT,
} from "./battleText.ts";
import { Dialog } from "./Dialog.tsx";
import { Die, Icon } from "./icons.tsx";
import {
  BUILDING_TEXT,
  CARD_TEXT,
  cardPriceText,
  LEVEL_TEXT,
  MISSION_TEXT,
  needText,
  plural,
  resourceText,
  TECH_TEXT,
  techUnlock,
  UNIT_TEXT,
} from "./text.ts";

const Faces = ({ unit }: { unit: UnitType }) => (
  <div className="dice">
    {[1, 2, 3, 4, 5, 6].map((value) => (
      <Die key={value} unit={unit} face={faceOf(unit, value, false)} />
    ))}
  </div>
);

export function Rules({ onClose }: { onClose: () => void }) {
  return (
    <Dialog title="Cómo se juega" onClose={onClose} className="rules">
      <p>
        Gana quien tenga más <b>Dominio</b> al acabar la ronda en la que alguien llega a{" "}
        {RULES.dominionGoal}, o la ronda {RULES.maxRounds}.
      </p>
      <h3>Tu turno</h3>
      <p>
        Cosechas lo que dan tus sectores. Después haces {RULES.actionsPerTurn} acciones, repetidas o
        no:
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
          <b>Mejorar.</b> Pagas azufre y subes a nivel II un edificio tuyo.
        </li>
        <li>
          <b>Investigar.</b> Pagas azufre y subes un nivel en una rama de tecnología.
        </li>
        <li>
          <b>Cambiar una misión secreta</b> por otra.
        </li>
        <li>
          <b>Jugar una carta.</b> No cuesta nada más.
        </li>
      </ul>
      <p>
        Comprar una carta no gasta acción. Cuesta {cardPriceText("baal")}, y no sabes cuál te
        tocará. En la mano caben {RULES.handLimit}.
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
        Una batalla entre demonios dura hasta {RULES.battleRounds} rondas. Al empezar, cada bando
        roba una táctica por tropa, con un mínimo de {TACTICS_HAND.min} y un máximo de{" "}
        {TACTICS_HAND.max}. En cada ronda:
      </p>
      <ol>
        <li>
          Los dos eligen una táctica en secreto y la descubren a la vez. No se puede repetir en la
          misma batalla.
        </li>
        <li>{BEATS_TEXT}</li>
        <li>
          Cada tropa tira su dado. El tridente es un ataque; el escudo, una defensa; el cuerno, un
          apoyo, y el hueso roto, un fallo.
        </li>
        <li>
          Tiene superioridad quien vence con su táctica. Si ninguna vence, quien saca más apoyos.
        </li>
        <li>
          Cada ataque que el rival no para con una defensa mata una tropa suya, en el orden que dice
          tu táctica.
        </li>
      </ol>
      <ul>
        <li>
          Conquistas el sector si mueren todos los defensores y te queda alguna tropa. Si no, los
          atacantes vivos vuelven a su sector.
        </li>
        <li>
          Un guardián lucha una sola ronda, con tantos dados de Coloso como su fuerza y una táctica
          al azar. Se va si pierde todos sus dados o si pierde más que tú.
        </li>
        <li>En un sector vacío y sin Bastión se entra sin batalla.</li>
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
      <p>Cada rama tiene tres niveles, que cuestan {RULES.techCost.join(", ")} azufre.</p>
      {TECH_BRANCHES.map((branch) => (
        <ul key={branch} className="plain">
          {([1, 2, 3] as const).map((level) => {
            const { name, detail } = techUnlock(branch, level);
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
      <p>
        Cada una cuesta {resourceText("souls", UNITS.imp.cost)}. Las mejores llevan un aro claro: su
        tecnología cambia un fallo del dado por un ataque.
      </p>
      <ul className="plain">
        {UNIT_TYPES.map((type) => (
          <li key={type}>
            <Icon name={type} size={24} />
            <span>
              <b>{UNIT_TEXT[type].name}.</b> {UNIT_TEXT[type].note} Mejora con{" "}
              {TECH_TEXT[UNITS[type].elite].name} II.
              <Faces unit={type} />
            </span>
          </li>
        ))}
      </ul>
      <p>
        En la cara con una raya, el cuerno cuenta mientras los apoyos deciden la superioridad. Si ya
        la ha decidido la táctica, cuenta el escudo.
      </p>
      <h3>Tácticas</h3>
      <p>
        Las que cuentas son de las tropas que llevas. De cada una se juega la primera versión que
        permitan tus tropas vivas. Salvo las que repiten apoyos, piden superioridad.
      </p>
      {UNIT_TYPES.map((type) => (
        <ul key={type} className="plain">
          {TACTIC_IDS.filter((id) => TACTICS[id].deck === type).map((id) => (
            <li key={id}>
              <Icon name={type} size={24} />
              <span>
                <b>
                  {TACTIC_TEXT[id]}, {STANCE_TEXT[TACTICS[id].stance].toLowerCase()}.
                </b>{" "}
                {TACTICS[id].versions.map((version) => (
                  <span key={version.id}>
                    Con {needsText(version)}, {VERSION_TEXT[version.id].name}:{" "}
                    {VERSION_TEXT[version.id].effect}{" "}
                    {version.order && `${killsText(version.order)} `}
                  </span>
                ))}
                {killsText(TACTICS[id].order)}
              </span>
            </li>
          ))}
        </ul>
      ))}
      <h3>Edificios</h3>
      <p>
        Un edificio hace efecto en cuanto lo construyes. Además, salvo el Bastión, da{" "}
        {plural(RULES.buildingDefense, "escudo", "escudos")} por nivel al ejército que defiende su
        sector, solo en la primera ronda de la batalla. Mejorarlo cuesta lo mismo que construirlo.
        Los especiales solo se levantan en su terreno. En el tablero, el nivel II se ve en amarillo.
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
      <p>
        Empiezas con {RULES.startingHand}. Las demás se compran, o salen de las Ruinas y del
        Coliseo. Lo que dura hasta tu próximo turno se ve en el tablero.
      </p>
      <ul className="plain">
        {CARD_IDS.map((id) => (
          <li key={id}>
            <span>
              <b>{CARD_TEXT[id].name}.</b> {CARD_TEXT[id].effect} Hay {CARDS[id].copies}.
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
