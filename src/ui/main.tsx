import "@fontsource-variable/grenze-gotisch/index.css";
import "@fontsource/alegreya/latin-400.css";
import "@fontsource/alegreya/latin-700.css";
import "./styles.css";
import { StrictMode, useEffect, useLayoutEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { followPage, wakeSound } from "./audio.ts";
import { codeOf, hashOf } from "./connection.ts";
import { Game } from "./Game.tsx";
import { Menu } from "./Menu.tsx";
import { rematch } from "./newMatch.ts";
import { Online } from "./Online.tsx";
import { Rules } from "./Rules.tsx";
import type { Match } from "./storage.ts";
import { type Pace, useMatch } from "./useMatch.ts";

interface Played {
  match: Match;
  pace: { now: Pace; set: (pace: Pace) => void };
  onExit: () => void;
  onRules: () => void;
  onRematch: () => void;
}

const OneGame = ({ match, pace, ...exits }: Played) => (
  <Game game={useMatch(match, pace.now)} pace={pace} {...exits} />
);

/** Las partidas en este dispositivo: la primera y sus revanchas. */
function LocalGame({ match, ...exits }: { match: Match; onExit: () => void; onRules: () => void }) {
  const [pace, setPace] = useState<Pace>("normal");
  const [{ number, current }, setPlayed] = useState({ number: 1, current: match });
  return (
    <OneGame
      key={number}
      match={current}
      pace={{ now: pace, set: setPace }}
      onRematch={() => setPlayed({ number: number + 1, current: rematch(current) })}
      {...exits}
    />
  );
}

function App() {
  const [match, setMatch] = useState<Match | null>(null);
  const [room, setRoom] = useState(() => codeOf(location.hash));
  const [rules, setRules] = useState(false);
  useEffect(() => {
    const follow = () => {
      const code = codeOf(location.hash);
      setRoom(code);
      // La partida local ya está guardada: se continúa desde la portada.
      if (code) setMatch(null);
    };
    window.addEventListener("hashchange", follow);
    return () => window.removeEventListener("hashchange", follow);
  }, []);
  // Las pantallas son más largas que un móvil: cada una se abre por arriba.
  useLayoutEffect(() => {
    window.scrollTo(0, 0);
  }, [match, room]);
  const onRules = () => setRules(true);
  return (
    <>
      {room ? (
        <Online
          key={room}
          code={room}
          onRules={onRules}
          onExit={() => {
            history.pushState(null, "", location.pathname + location.search);
            setRoom(null);
          }}
        />
      ) : match ? (
        <LocalGame match={match} onRules={onRules} onExit={() => setMatch(null)} />
      ) : (
        <Menu
          onStart={setMatch}
          onRules={onRules}
          onRoom={(code) => {
            location.hash = hashOf(code);
          }}
        />
      )}
      {rules && <Rules onClose={() => setRules(false)} />}
    </>
  );
}

document.addEventListener("click", wakeSound, { capture: true });
document.addEventListener("visibilitychange", followPage);

createRoot(document.getElementById("root") as HTMLElement).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
