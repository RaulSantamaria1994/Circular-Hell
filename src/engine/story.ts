// Lo que se cuenta de una partida al acabarla. Se anota con cada suceso, porque la crónica olvida.
import { countUnits } from "./board.ts";
import type { GameEvent, Story } from "./types.ts";

export const newStory = (): Story => ({
  origins: [0, 1, 2, 3].map(() => ({ public: 0, secret: 0, throne: 0 })),
  battle: null,
});

type BattleEvent = Extract<GameEvent, { type: "battle" }>;
/** Un Bastión sin tropas pelea con dados, y ahí solo muere quien ataca. */
const deaths = ({ attack, defense, guards }: BattleEvent) =>
  countUnits(attack.losses) + (guards > 0 ? 0 : countUnits(defense.losses));

export function record(story: Story, round: number, event: GameEvent): void {
  if (event.type === "harvest") story.origins[event.player].throne += event.dominion;
  if (event.type === "claim")
    story.origins[event.player][event.secret ? "secret" : "public"] += event.dominion;
  // Los guardianes no son de nadie. A igualdad de muertos, la última: es la que más se recuerda.
  if (event.type === "battle" && event.defense.player !== null) {
    const fallen = deaths(event);
    if (fallen > 0 && (!story.battle || fallen >= deaths(story.battle.event)))
      story.battle = { round, event: { ...event, rounds: [] } };
  }
}
