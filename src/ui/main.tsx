import "@fontsource-variable/grenze-gotisch/index.css";
import "@fontsource/alegreya-sans/latin-400.css";
import "@fontsource/alegreya-sans/latin-700.css";
import "./styles.css";
import { StrictMode, useEffect, useLayoutEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { codeOf, hashOf } from "./connection.ts";
import { Game } from "./Game.tsx";
import { Menu } from "./Menu.tsx";
import { Online } from "./Online.tsx";
import { Rules } from "./Rules.tsx";
import { wakeSound } from "./sound.ts";
import type { Match } from "./storage.ts";
import { type Pace, useMatch } from "./useMatch.ts";

/** Una partida en este dispositivo. */
function LocalGame({ match, ...exits }: { match: Match; onExit: () => void; onRules: () => void }) {
  const [pace, setPace] = useState<Pace>("normal");
  return <Game game={useMatch(match, pace)} pace={{ now: pace, set: setPace }} {...exits} />;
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

createRoot(document.getElementById("root") as HTMLElement).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
