import { CARDS, type CardId, type GameView, isBattleCard, RULES } from "../engine/index.ts";
import { Icon } from "./icons.tsx";
import { cardProblem } from "./plan.ts";
import { CARD_TEXT, KIND_TEXT } from "./text.ts";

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
  return (
    <section className="hand" aria-label="Tu mano">
      <h2>
        Tu mano <small>{`${hand.length} de ${RULES.handLimit} cartas`}</small>
      </h2>
      {hand.length === 0 && <p>No tienes cartas. Robas una en cada cosecha.</p>}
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
              <p>
                {CARD_TEXT[card].effect}
                {kind === "upgrade" && ` Te da ${RULES.upgradeDominion} Dominio.`}
              </p>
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
                    aria-label={`Quemar ${CARD_TEXT[card].name} por ${RULES.burnGain} alma`}
                    title="Quemar por 1 alma"
                    onClick={() => onBurn(card, "souls")}
                  >
                    +{RULES.burnGain} <Icon name="souls" size={16} />
                  </button>
                  <button
                    type="button"
                    aria-label={`Quemar ${CARD_TEXT[card].name} por ${RULES.burnGain} azufre`}
                    title="Quemar por 1 azufre"
                    onClick={() => onBurn(card, "brimstone")}
                  >
                    +{RULES.burnGain} <Icon name="brimstone" size={16} />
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
