import "@fontsource-variable/grenze-gotisch/index.css";
import "@fontsource/alegreya-sans/latin-400.css";
import "@fontsource/alegreya-sans/latin-700.css";
import "./styles.css";
import { StrictMode, useState } from "react";
import { createRoot } from "react-dom/client";
import { Game } from "./Game.tsx";
import { Menu } from "./Menu.tsx";
import { Rules } from "./Rules.tsx";
import { loadMatch, type Match } from "./storage.ts";

function App() {
  const [match, setMatch] = useState<Match | null>(null);
  const [saved, setSaved] = useState(loadMatch);
  const [rules, setRules] = useState(false);
  return (
    <>
      {match ? (
        <Game
          match={match}
          onRules={() => setRules(true)}
          onExit={() => {
            setSaved(loadMatch());
            setMatch(null);
          }}
        />
      ) : (
        <Menu saved={saved} onStart={setMatch} onRules={() => setRules(true)} />
      )}
      {rules && <Rules onClose={() => setRules(false)} />}
    </>
  );
}

createRoot(document.getElementById("root") as HTMLElement).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
