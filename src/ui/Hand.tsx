import { type CardId, type GameView, RULES } from "../engine/index.ts";
import { Engraving } from "./art.tsx";
import { Why } from "./HelpPanel.tsx";
import { sharedReason } from "./help.ts";
import { cardProblem } from "./plan.ts";
import { CARD_TEXT, cardKind, cardPriceText, KIND_TEXT } from "./text.ts";

export function Hand({
  view,
  myTurn,
  bought,
  onPlay,
}: {
  view: GameView;
  myTurn: boolean;
  /** La carta que acaba de tocarte, si lo último ha sido comprarla. */
  bought: CardId | null;
  onPlay: (card: CardId) => void;
}) {
  const { faction, hand: cards } = view.players[view.viewer];
  // La última que ha llegado va delante: en el móvil no caben todas a la vista.
  const hand = cards.filter((card): card is CardId => card !== null).reverse();
  const shared = myTurn ? sharedReason(hand.map((card) => cardProblem(view, card))) : null;
  return (
    <section className="hand" aria-label="Tu mano">
      <p>
        Tienes {hand.length} de {RULES.handLimit} cartas.
        {hand.length === 0
          ? ` Compra una por ${cardPriceText(faction)}.`
          : " Jugarlas no cuesta nada."}
      </p>
      <Why>{shared}</Why>
      {/* La clave devuelve la lista al principio cuando llega o se va una carta. */}
      <ul key={hand.length}>
        {hand.map((card, i) => {
          const problem = cardProblem(view, card);
          const fresh = bought !== null && i === 0;
          return (
            <li key={hand.length - i} className={`card ${cardKind(card)}${fresh ? " fresh" : ""}`}>
              <header>{fresh ? "Recién comprada" : KIND_TEXT[cardKind(card)]}</header>
              <Engraving of={card} />
              <h3>{CARD_TEXT[card].name}</h3>
              <p>{CARD_TEXT[card].effect}</p>
              {myTurn && (
                <>
                  {!shared && <Why>{problem}</Why>}
                  <button
                    type="button"
                    className="primary"
                    disabled={problem !== null}
                    onClick={() => onPlay(card)}
                  >
                    Jugar
                  </button>
                </>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
