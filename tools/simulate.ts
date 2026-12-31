// Juega partidas completas entre cuatro IA y resume el equilibrio.
// Uso: npm run simulate -- [partidas] [semilla] [nivel]
// Con un nivel, un demonio juega en el más alto y los otros tres, en ese.
import { availableParallelism } from "node:os";
import { isMainThread, parentPort, Worker, workerData } from "node:worker_threads";
import { chooseAction } from "../src/ai/ai.ts";
import { SKILLS, type Skill } from "../src/ai/skill.ts";
import {
  applyAction,
  createGame,
  decider,
  FACTION_IDS,
  type FactionId,
  type GameEvent,
  isSameSpin,
  leadingSpin,
  type PlayerId,
  ranking,
  UNIT_TYPES,
  viewFor,
} from "../src/engine/index.ts";

/** Segundos que tarda una persona en cada cosa. Estimación, no medida. */
const SECONDS = { turn: 25, action: 22, round: 20, quick: 8, pick: 10 };

/** Ronda en la que empieza la segunda parte de la partida. */
const LATE_ROUND = 9;
/** Azufre sin gastar a partir del que se da por sobrante. */
const RICH = 8;

const permutations = (items: FactionId[]): FactionId[][] =>
  items.length < 2
    ? [items]
    : items.flatMap((item) =>
        permutations(items.filter((other) => other !== item)).map((rest) => [item, ...rest]),
      );
const seatings = permutations(FACTION_IDS);

type Table = Record<string, number>;
const bump = (table: Table, key: string, by = 1) => {
  table[key] = (table[key] ?? 0) + by;
};

interface Summary {
  /** Contadores que se suman entre partidas. */
  totals: Table;
  rounds: number;
  minutes: number;
  margin: number;
}

function playGame(seed: number, factions: FactionId[], lone: PlayerId, skill: Skill): Summary {
  let state = createGame({ seed, factions });
  const totals: Table = {};
  const perPlayer: Table[] = [{}, {}, {}, {}];
  let seconds = 0;
  let lastEvent = 0;
  let steps = 0;
  const throne = state.sectors.findIndex((sector) => sector.terrain === "throne");
  let crowned = false;

  const read = (event: GameEvent) => {
    if (event.type === "harvest") {
      bump(totals, "source:Trono", event.dominion);
      if (event.dominion > 0) bump(totals, "throneHarvests");
    }
    if (event.type === "capture" && event.sector === throne) {
      if (!crowned) {
        bump(totals, "throneGames");
        bump(totals, "throneRound", state.round);
      }
      crowned = true;
      bump(totals, "throneCaptures");
    }
    if (event.type === "claim") {
      seconds += SECONDS.quick;
      bump(totals, `source:misiones ${event.secret ? "secretas" : "públicas"}`, event.dominion);
      bump(totals, `mission:${event.mission}`);
    }
    if (event.type === "turn") seconds += SECONDS.turn;
    if (event.type === "pick") {
      seconds += SECONDS.pick;
      bump(totals, `pick:${event.sin}`);
    }
    if (event.type === "sin" && event.from !== null) {
      seconds += SECONDS.quick;
      bump(totals, `borrow:${event.sin}`);
    }
    if (["march", "recruit", "build", "power", "swap", "card"].includes(event.type))
      seconds += SECONDS.action;
    if (event.type === "buy" || event.type === "bid") seconds += SECONDS.quick;
    if (event.type === "bid") {
      bump(totals, "bids");
      bump(totals, "bidSouls", event.souls);
      bump(totals, `bidder:${event.player}`);
    }
    if (event.type === "card") bump(totals, `card:${event.card}`);
    if (event.type === "battle") {
      seconds += event.rounds.length * SECONDS.round;
      bump(totals, "battles");
      if (event.attackerWins) {
        bump(totals, "battlesWon");
      }
      if (event.defense.player !== null) {
        bump(totals, "battlesBetweenPlayers");
        bump(totals, "rounds", event.rounds.length);
        if (!event.attackerWins) bump(totals, "stands");
      }
    }
    if (event.type === "rotate" && event.cause === "passive") bump(totals, "count:giro pasivo");
    if ("player" in event && event.player !== null) {
      const { player } = event;
      if (event.type === "build") bump(perPlayer[player], `build ${event.building} ${event.level}`);
      else bump(perPlayer[player], event.type);
      if (event.type === "recruit")
        for (const type of UNIT_TYPES)
          if (event.units[type] > 0) bump(perPlayer[player], `unit ${type}`, event.units[type]);
    }
  };

  while (state.winner === null) {
    const id = decider(state);
    const action = chooseAction(viewFor(state, id), id === lone ? "hard" : skill);
    if (action.type === "endTurn") {
      const { souls, brimstone } = state.players[state.active];
      const stage = state.round < LATE_ROUND ? "early" : "late";
      bump(totals, `turns:${stage}`);
      bump(totals, `souls:${stage}`, souls);
      bump(totals, `brimstone:${stage}`, brimstone);
      if (brimstone >= RICH) bump(totals, `rich:${stage}`);
    }
    if (action.type === "endTurn" && state.active === 3) {
      bump(totals, "wheels");
      if (state.bids.length > 0) bump(totals, "wheelsBid");
      if (new Set(state.bids.map((bid) => bid.player)).size > 1) bump(totals, "wheelsFought");
      if (!isSameSpin(leadingSpin(state), state.wheel)) bump(totals, "wheelsChanged");
    }
    const result = applyAction(state, action);
    if (!result.ok) throw new Error(`${result.reason} ${JSON.stringify(action)}`);
    state = result.state;
    for (const event of state.events) if (event.id > lastEvent) read(event);
    lastEvent = state.nextEvent - 1;
    if (++steps > 5000) throw new Error(`La partida con semilla ${seed} no termina.`);
  }

  const winner: PlayerId = state.winner;
  const [first, second] = ranking(state).map((id) => state.players[id].dominion);
  bump(totals, `win:${state.players[winner].faction}`);
  bump(totals, `seat:${winner}`);
  if (winner === lone) bump(totals, "lone");
  bump(totals, "loneDominion", state.players[lone].dominion);
  for (const id of state.table) bump(totals, `powerSeen:${id}`);
  for (const { id: owner, powers } of state.players)
    for (const id of powers) {
      bump(totals, `powerSeen:${id}`);
      bump(totals, `power:${id}`);
      if (owner === winner) bump(totals, `powerWon:${id}`);
    }
  for (const player of state.players) {
    bump(totals, `dominion:${player.faction}`, player.dominion);
    for (const [key, value] of Object.entries(perPlayer[player.id])) {
      bump(totals, `count:${key}`, value);
      if (player.id === winner) bump(totals, `winner:${key}`, value);
    }
  }
  return { totals, rounds: state.round, minutes: seconds / 60, margin: first - second };
}

interface Job {
  games: number;
  seed: number;
  skill: Skill;
  index: number;
  step: number;
}

function runShare({ games, seed, skill, index, step }: Job): Summary[] {
  const results: Summary[] = [];
  for (let game = index; game < games; game += step) {
    // El demonio que juega distinto cambia de asiento al acabar cada vuelta de órdenes de turno.
    const lone = (Math.floor(game / seatings.length) % 4) as PlayerId;
    results.push(playGame(seed * 1_000_003 + game, seatings[game % seatings.length], lone, skill));
  }
  return results;
}

function report(results: Summary[], seed: number, skill: Skill): void {
  const games = results.length;
  const t: Table = {};
  for (const { totals } of results)
    for (const [key, value] of Object.entries(totals)) bump(t, key, value);
  const get = (key: string) => t[key] ?? 0;
  const group = (prefix: string) =>
    Object.keys(t)
      .filter((key) => key.startsWith(prefix))
      .map((key) => key.slice(prefix.length));
  const percent = (value: number, total: number) => `${((100 * value) / total).toFixed(1)} %`;
  const spread = (values: number[], digits: number) => {
    const sorted = [...values].sort((a, b) => a - b);
    const at = (q: number) => sorted[Math.floor(q * (sorted.length - 1))].toFixed(0);
    const mean = values.reduce((a, b) => a + b, 0) / values.length;
    return `media ${mean.toFixed(digits)}, de ${at(0.1)} a ${at(0.9)} en el 80 % central`;
  };

  console.log(`Partidas: ${games}. Semilla: ${seed}.\n`);
  if (skill !== "hard") {
    const rest = FACTION_IDS.reduce((sum, f) => sum + get(`dominion:${f}`), -get("loneDominion"));
    console.log(
      `Uno en «hard» contra tres en «${skill}»: gana el ${percent(get("lone"), games)}, con ${(get("loneDominion") / games).toFixed(1)} de Dominio frente a ${(rest / games / 3).toFixed(1)}.\n`,
    );
  }
  console.log("Victorias por facción (Dominio medio):");
  for (const f of FACTION_IDS)
    console.log(
      `  ${f}: ${percent(get(`win:${f}`), games)} (${(get(`dominion:${f}`) / games).toFixed(1)})`,
    );
  for (const [stage, label] of [
    ["early", `antes de la ronda ${LATE_ROUND}`],
    ["late", `desde la ronda ${LATE_ROUND}`],
  ]) {
    const left = (key: string) => (get(`${key}:${stage}`) / get(`turns:${stage}`)).toFixed(1);
    console.log(
      `Sin gastar al acabar el turno, ${label}: ${left("souls")} almas y ${left("brimstone")} azufre; ${RICH} azufres o más, en el ${percent(get(`rich:${stage}`), get(`turns:${stage}`))} de los turnos.`,
    );
  }
  console.log(
    `Victorias por orden de turno: ${[0, 1, 2, 3].map((s) => percent(get(`seat:${s}`), games)).join(", ")}`,
  );
  const values = (key: "rounds" | "minutes" | "margin") => results.map((r) => r[key]);
  console.log(`Rondas: ${spread(values("rounds"), 1)}.`);
  console.log(`Minutos estimados: ${spread(values("minutes"), 0)}.`);
  console.log(`Ventaja del ganador: ${spread(values("margin"), 1)}.`);

  const dominion = group("source:").reduce((sum, key) => sum + get(`source:${key}`), 0);
  console.log("\nOrigen del Dominio:");
  for (const key of group("source:"))
    console.log(`  ${key}: ${percent(get(`source:${key}`), dominion)}`);
  const crowned = get("throneGames");
  const when = crowned
    ? `, la primera vez en la ronda ${(get("throneRound") / crowned).toFixed(1)} de media`
    : "";
  const perGame = (key: string) => (get(key) / games).toFixed(1);
  console.log(
    `Trono: se conquista en el ${percent(crowned, games)} de las partidas${when}; por partida, cambia de manos ${perGame("throneCaptures")} veces y da Dominio ${perGame("throneHarvests")}.`,
  );
  console.log(
    `Batallas por partida: ${(get("battles") / games).toFixed(1)}; entre demonios: ${percent(get("battlesBetweenPlayers"), get("battles"))}; gana quien ataca: ${percent(get("battlesWon"), get("battles"))}; el demonio atacado resiste: ${percent(get("stands"), get("battlesBetweenPlayers"))}; rondas entre demonios: ${(get("rounds") / get("battlesBetweenPlayers")).toFixed(1)}.`,
  );
  const wheels = (key: string) => percent(get(key), get("wheels"));
  console.log(
    `Rueda: por partida se puja ${perGame("bids")} veces, ${perGame("bidSouls")} almas; con pujas acaba el ${wheels("wheelsBid")} de las rondas, con las de varios demonios el ${wheels("wheelsFought")}, y el giro anunciado cambia en el ${wheels("wheelsChanged")}; pujan por orden de turno ${[0, 1, 2, 3].map((s) => percent(get(`bidder:${s}`), get("bids"))).join(", ")}.`,
  );
  console.log("\nPor jugador y partida (media / ganador):");
  for (const key of group("count:").sort())
    console.log(
      `  ${key}: ${(get(`count:${key}`) / games / 4).toFixed(2)} / ${(get(`winner:${key}`) / games).toFixed(2)}`,
    );
  const missions = group("mission:").sort((a, b) => get(`mission:${b}`) - get(`mission:${a}`));
  console.log("\nMisiones cumplidas por partida:");
  console.log(
    `  ${missions.map((id) => `${id} ${(get(`mission:${id}`) / games).toFixed(2)}`).join(", ")}`,
  );
  const each = (label: string, prefix: string) => {
    const ids = group(prefix).sort((a, b) => get(prefix + b) - get(prefix + a));
    const total = ids.reduce((sum, id) => sum + get(prefix + id), 0);
    console.log(
      `\n${label}: ${(total / games).toFixed(1)}\n  ${ids.map((id) => `${id} ${percent(get(prefix + id), total)}`).join(", ")}`,
    );
  };
  // Quien gana suele tener más poderes: lo que importa es si uno se aparta de los demás.
  const powers = group("powerSeen:").sort((a, b) => get(`power:${b}`) - get(`power:${a}`));
  console.log("\nPoderes (partidas en las que alguien lo compra, si sale / gana quien lo tiene):");
  for (const id of powers)
    console.log(
      `  ${id}: ${percent(get(`power:${id}`), get(`powerSeen:${id}`))} / ${percent(get(`powerWon:${id}`), get(`power:${id}`))}`,
    );
  each("Pecados elegidos por partida", "pick:");
  each("Pecados de un rival usados por partida", "borrow:");
  const cards = group("card:").sort((a, b) => get(`card:${b}`) - get(`card:${a}`));
  console.log("\nCartas jugadas por partida:");
  console.log(
    `  ${cards.map((id) => `${id} ${(get(`card:${id}`) / games).toFixed(2)}`).join(", ")}`,
  );
}

if (isMainThread) {
  const games = Number(process.argv[2] ?? 480);
  const seed = Number(process.argv[3] ?? 1);
  const skill = SKILLS.find((id) => id === (process.argv[4] ?? "hard"));
  if (!skill) throw new Error(`El nivel tiene que ser uno de estos: ${SKILLS.join(", ")}.`);
  const step = Math.min(availableParallelism(), games);
  const shares = await Promise.all(
    Array.from(
      { length: step },
      (_, index) =>
        new Promise<Summary[]>((resolve, reject) => {
          const worker = new Worker(new URL(import.meta.url), {
            workerData: { games, seed, skill, index, step },
          });
          worker.once("message", resolve);
          worker.once("error", reject);
        }),
    ),
  );
  report(shares.flat(), seed, skill);
} else {
  parentPort?.postMessage(runShare(workerData));
}
