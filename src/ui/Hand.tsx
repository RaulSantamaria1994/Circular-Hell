import {
  burnGain,
  CARDS,
  type CardId,
  type GameView,
  isBattleCard,
  RULES,
} from "../engine/index.ts";
import { Icon } from "./icons.tsx";
import { cardProblem } from "./plan.ts";
import { CARD_TEXT, KIND_TEXT, resourceText } from "./text.ts";

export function Hand({
  view,
  myTurn,
  onPlay,
  onBurn,
}: {
  view: GameView;
  myTurn: boolean;
  onPlay: (card: CardId) => void;
  onBurn: (card: CardId, gain: "souls" | "brimstone") => void;
}) {
  const hand = view.players[view.viewer].hand.filter((card): card is CardId => card !== null);
  const gain = burnGain(view.players[view.viewer].faction);
  return (
    <section className="hand" aria-label="Tu mano">
      <p>
        Tienes {hand.length} de {RULES.handLimit} cartas.
      </p>
      {hand.length === 0 && <p>Robas una en cada cosecha.</p>}
      <ul>
        {hand.map((card, i) => {
          const { kind, cost, resource } = CARDS[card];
          const problem = isBattleCard(card) ? "Se juega en batalla." : cardProblem(view, card);
          return (
            <li key={i} className={`card kind-${kind}`}>
              <header>
                <span>{KIND_TEXT[kind]}</span>
                <span className="cost">
                  {cost} <Icon name={resource} size={15} />
                </span>
              </header>
              <h3>{CARD_TEXT[card].name}</h3>
              <p>{CARD_TEXT[card].effect}</p>
              {myTurn && (
                <footer>
                  <button
                    type="button"
                    className="primary"
                    disabled={problem !== null}
                    title={problem ?? undefined}
                    onClick={() => onPlay(card)}
                  >
                    {isBattleCard(card) ? "En batalla" : "Jugar"}
                  </button>
                  <button
                    type="button"
                    aria-label={`Quemar ${CARD_TEXT[card].name} por ${resourceText("souls", gain)}`}
                    title={`Quemar por ${resourceText("souls", gain)}`}
                    onClick={() => onBurn(card, "souls")}
                  >
                    +{gain} <Icon name="souls" size={16} />
                  </button>
                  <button
                    type="button"
                    aria-label={`Quemar ${CARD_TEXT[card].name} por ${resourceText("brimstone", gain)}`}
                    title={`Quemar por ${resourceText("brimstone", gain)}`}
                    onClick={() => onBurn(card, "brimstone")}
                  >
                    +{gain} <Icon name="brimstone" size={16} />
                  </button>
                </footer>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
