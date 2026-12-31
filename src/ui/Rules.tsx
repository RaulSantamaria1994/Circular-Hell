import type { ReactNode } from "react";
import {
  BUILDINGS,
  CARD_IDS,
  CARDS,
  faceOf,
  MISSION_IDS,
  MISSIONS,
  POWER_IDS,
  RULES,
  SIN_IDS,
  TACTIC_IDS,
  TACTICS,
  TACTICS_HAND,
  UNIT_TYPES,
  UNITS,
  type UnitType,
} from "../engine/index.ts";
import { Engraving } from "./art.tsx";
import {
  BEATS_TEXT,
  killsText,
  needsText,
  STANCE_TEXT,
  TACTIC_TEXT,
  VERSION_TEXT,
} from "./battleText.ts";
import { Dialog } from "./Dialog.tsx";
import { GLOSSARY, MEANING } from "./glossary.ts";
import { sinText, wheelText } from "./help.ts";
import { Die, Icon } from "./icons.tsx";
import {
  BUILDING_TEXT,
  CARD_TEXT,
  cardPriceText,
  MISSION_TEXT,
  POWER_TEXT,
  plural,
  resourceText,
  SIN_TEXT,
  UNIT_TEXT,
} from "./text.ts";

const Faces = ({ unit }: { unit: UnitType }) => (
  <div className="dice">
    {[1, 2, 3, 4, 5, 6].map((value) => (
      <Die key={value} unit={unit} face={faceOf(unit, value, false)} />
    ))}
  </div>
);

/** Un capítulo, cerrado hasta que se toca. */
const Chapter = ({ title, children }: { title: string; children: ReactNode }) => (
  <details>
    <summary>
      <h3>{title}</h3>
    </summary>
    <div>{children}</div>
  </details>
);

export function Rules({ onClose }: { onClose: () => void }) {
  return (
    <Dialog title="Cómo se juega" onClose={onClose} className="rules">
      <p>
        Gana quien tenga más <b>Dominio</b> al acabar la ronda en la que alguien llega a{" "}
        {RULES.dominionGoal}, o la ronda {RULES.maxRounds}.
      </p>
      <div className="notes">
        <Chapter title="Qué es cada cosa">
          {GLOSSARY.map(({ title, intro, icons }) => (
            <section key={title}>
              <h4>{title}</h4>
              {intro && <p>{intro}</p>}
              <ul className="plain">
                {icons.map((icon) => (
                  <li key={icon}>
                    <Icon name={icon} size={24} />
                    <span>
                      <b>{MEANING[icon][0]}.</b> {MEANING[icon][1]}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </Chapter>
        <Chapter title="Los siete pecados">
          {sinText.map((text) => (
            <p key={text}>{text}</p>
          ))}
          <ul className="plain">
            {SIN_IDS.map((id) => (
              <li key={id}>
                <Engraving of={id} />
                <span>
                  <Icon name={id} size={18} /> <b>{SIN_TEXT[id].name}.</b> {SIN_TEXT[id].effect}
                </span>
              </li>
            ))}
          </ul>
        </Chapter>
        <Chapter title="Tu turno">
          <p>
            Cosechas lo que dan tus sectores y hace efecto tu pecado. Después haces{" "}
            {RULES.actionsPerTurn} acciones, repetidas o no:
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
              <b>Comprar un poder.</b> Pagas azufre y te lo quedas toda la partida.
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
            La flecha junto a «Acabar turno» deshace tu última acción. No puede volver más atrás de
            una que tire dados, robe cartas o misiones, o descubra un sector.
          </p>
        </Chapter>
        <Chapter title="El infierno gira">
          <p>
            La rueda anuncia un giro, y al acabar la ronda se hace. Todo lo que hay en el anillo
            viaja con él, así que cambian tus vecinos.
          </p>
          <p>
            En tu turno puedes pujar: pones almas en cualquiera de los seis giros, sin gastar acción
            y a la vista de todos. {wheelText}
          </p>
        </Chapter>
        <Chapter title="Batalla">
          <p>
            Una batalla entre demonios dura hasta {RULES.battleRounds} rondas. Al empezar, cada
            bando roba una táctica por tropa, con un mínimo de {TACTICS_HAND.min} y un máximo de{" "}
            {TACTICS_HAND.max}. En cada ronda:
          </p>
          <ol>
            <li>
              Los dos eligen una táctica en secreto y la descubren a la vez. No se puede repetir en
              la misma batalla.
            </li>
            <li>{BEATS_TEXT}</li>
            <li>
              Cada tropa tira su dado. El tridente es un ataque; el escudo, una defensa; el cuerno,
              un apoyo, y el hueso roto, un fallo.
            </li>
            <li>
              Tiene superioridad quien vence con su táctica. Si ninguna vence, quien saca más
              apoyos.
            </li>
            <li>
              Cada ataque que el rival no para con una defensa mata una tropa suya, en el orden que
              dice tu táctica.
            </li>
          </ol>
          <ul>
            <li>
              Conquistas el sector si mueren todos los defensores y te queda alguna tropa. Si no,
              los atacantes vivos vuelven a su sector.
            </li>
            <li>
              Un guardián lucha una sola ronda, con tantos dados de Coloso como su fuerza y una
              táctica al azar. Se va si pierde todos sus dados o si pierde más que tú.
            </li>
            <li>En un sector vacío y sin Bastión se entra sin batalla.</li>
          </ul>
        </Chapter>
        <Chapter title="Dominio y misiones">
          <ul>
            <li>{RULES.throneDominion} en cada cosecha si tienes el Trono.</li>
            <li>
              Las misiones. Hay {RULES.publicMissions} públicas, para quien llegue antes, y cada
              demonio tiene {RULES.secretMissions} secretas. Cumplir una no gasta acción, y puedes
              cumplir {RULES.claimsPerTurn[0]} por turno.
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
                  <b>{MISSION_TEXT[id].name}.</b> {MISSION_TEXT[id].goal} Da {MISSIONS[id].dominion}
                  .
                </span>
              </li>
            ))}
          </ul>
        </Chapter>
        <Chapter title="Poderes">
          <p>
            Hay {POWER_IDS.length}, con una sola copia de cada uno, y {RULES.tablePowers} a la
            vista. Comprar uno gasta una acción y cuesta{" "}
            {resourceText("brimstone", RULES.powerCost)}, y {RULES.powerStep} más por cada poder que
            ya tengas. Es tuyo toda la partida.
          </p>
          <p>Al acabar cada turno salen otros en el sitio de los comprados, mientras queden.</p>
          <ul className="plain">
            {POWER_IDS.map((id) => (
              <li key={id}>
                <Engraving of={id} />
                <span>
                  <b>{POWER_TEXT[id].name}.</b> {POWER_TEXT[id].effect}
                </span>
              </li>
            ))}
          </ul>
        </Chapter>
        <Chapter title="Tropas">
          <p>
            Cada una cuesta {resourceText("souls", UNITS.imp.cost)}. Las mejores llevan un aro
            dorado: un poder cambia un fallo de su dado por un ataque.
          </p>
          <ul className="plain">
            {UNIT_TYPES.map((type) => (
              <li key={type}>
                <Icon name={type} size={24} />
                <span>
                  <b>{UNIT_TEXT[type].name}.</b> {UNIT_TEXT[type].note}
                  <Faces unit={type} />
                </span>
              </li>
            ))}
          </ul>
          <p>
            En la cara con una raya, el cuerno cuenta mientras los apoyos deciden la superioridad.
            Si ya la ha decidido la táctica, cuenta el escudo.
          </p>
        </Chapter>
        <Chapter title="Tácticas">
          <p>
            Las que cuentas son de las tropas que llevas. De cada una se juega la primera versión
            que permitan tus tropas vivas. Salvo las que repiten apoyos, piden superioridad.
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
        </Chapter>
        <Chapter title="Edificios">
          <p>
            Un edificio hace efecto en cuanto lo construyes. Además, salvo el Bastión, da{" "}
            {plural(RULES.buildingDefense, "escudo", "escudos")} por nivel al ejército que defiende
            su sector, solo en la primera ronda de la batalla. Mejorarlo cuesta lo mismo que
            construirlo. Los especiales solo se levantan en su terreno. En el tablero, el nivel II
            se ve en amarillo.
          </p>
          <ul className="plain">
            {(Object.keys(BUILDING_TEXT) as (keyof typeof BUILDING_TEXT)[]).map((id) => (
              <li key={id}>
                <Engraving of={id} />
                <span>
                  <Icon name={id} size={18} /> <b>{BUILDING_TEXT[id].name}.</b> {BUILDINGS[id].cost}{" "}
                  azufre.{" "}
                  {BUILDINGS[id].terrains && `Solo en: ${BUILDING_TEXT[id].place.toLowerCase()}. `}
                  {BUILDING_TEXT[id].effects[0]} Nivel II: {BUILDING_TEXT[id].effects[1]}
                </span>
              </li>
            ))}
          </ul>
        </Chapter>
        <Chapter title="Cartas">
          <p>
            Empiezas con {RULES.startingHand}. Las demás se compran, o salen de las Ruinas, del
            Coliseo, del poder Oráculo y del pecado Lujuria. Lo que dura hasta tu próximo turno se
            ve en el tablero.
          </p>
          <ul className="plain">
            {CARD_IDS.map((id) => (
              <li key={id}>
                <Engraving of={id} />
                <span>
                  <b>{CARD_TEXT[id].name}.</b> {CARD_TEXT[id].effect} Hay {CARDS[id].copies}.
                </span>
              </li>
            ))}
          </ul>
        </Chapter>
        <Chapter title="Quién hizo los dibujos">
          <p>
            Son grabados antiguos, hechos a mano y de dominio público. Los símbolos y los dados se
            dibujaron para este juego.
          </p>
          <ul>
            <li>
              Baal, Mammón, Belcebú, las tropas, los pecados, los poderes, el Bastión, las cartas
              Puente y Eclipse y el papel de fondo: <i lang="fr">Dictionnaire infernal</i>, de
              Jacques Collin de Plancy, París, 1863. Los demonios los dibujó Louis Le Breton y los
              grabó Jarrault. El Bastión lo grabó Sotain. De los demás dibujos de este libro, como
              el lobo de los Cerberos, no sabemos el autor.
            </li>
            <li>
              Casi todas las cartas, el Altar, el Coliseo y la Forja:{" "}
              <i lang="en">A Choice of Emblemes</i>, de Geffrey Whitney, Leiden, 1586, impreso por
              la casa Plantin.
            </li>
            <li>
              La carta Ancla y el Pandemónium: los <i lang="la">Emblemata</i> de Andrea Alciato,
              Amberes, 1577, también de Plantin.
            </li>
            <li>
              El Portal: <i>El descenso de Cristo al limbo</i>, de Pieter Bruegel el Viejo.
            </li>
            <li>
              La Mina: <i lang="la">De re metallica</i>, de Georgius Agricola, Basilea, 1556.
            </li>
            <li>
              Leviatán: la serpiente marina de Olaus Magnus, de 1555, copiada en{" "}
              <i lang="en">Sea Monsters Unmasked</i>, de Henry Lee, Londres, 1883.
            </li>
          </ul>
        </Chapter>
      </div>
      <button type="button" className="primary sticky" onClick={onClose}>
        Volver
      </button>
    </Dialog>
  );
}
