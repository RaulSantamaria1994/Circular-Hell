// Lo que se cuenta de una partida al acabarla. Se anota con cada suceso, porque la crónica olvida.
import { countUnits } from "./board.ts";
import type { GameEvent, Story } from "./types.ts";

export const newStory = (): Story => ({
  origins: [0, 1, 2, 3].map(() => ({ public: 0, secret: 0, throne: 0 })),
  battle: null,
});

type BattleEvent = Extract<GameEvent, { type: "battle" }>;
const deaths = ({ attack, defense }: BattleEvent) =>
  countUnits(attack.losses) + countUnits(defense.losses);

export function record(story: Story, round: number, event: GameEvent): void {
  if (event.type === "harvest") story.origins[event.player].throne += event.dominion;
  if (event.type === "claim")
    story.origins[event.player][event.secret ? "secret" : "public"] += event.dominion;
  // Solo entre dos ejércitos. A igualdad de muertos, la última: es la que más se recuerda.
  if (event.type === "battle" && event.defense.player !== null && event.guards === 0) {
    const fallen = deaths(event);
    if (fallen > 0 && (!story.battle || fallen >= deaths(story.battle.event)))
      story.battle = { round, event: { ...event, rounds: [] } };
  }
}
