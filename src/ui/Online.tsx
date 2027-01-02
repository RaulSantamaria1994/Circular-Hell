import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { SKILLS } from "../ai/skill.ts";
import { FACTION_IDS, type FactionId, type GameView } from "../engine/index.ts";
import { cleanName, MAX_NAME, type RoomView } from "../online/protocol.ts";
import { Portrait } from "./art.tsx";
import { hashOf } from "./connection.ts";
import { Game } from "./Game.tsx";
import { forgetRoom, nickname, rememberRoom, saveNickname } from "./storage.ts";
import { FACTION_TEXT, LOST_TEXT, plural, SKILL_TEXT } from "./text.ts";
import { type OnlineRoom, seatText, useOnlineMatch, useRoom } from "./useRoom.ts";

interface Exits {
  onExit: () => void;
  onRules: () => void;
}

/** Una sala: la espera, la partida o el motivo por el que no se puede entrar. */
export function Online({ code, onExit, onRules }: Exits & { code: string }) {
  const online = useRoom(code);
  const { room, link, ended, games } = online;
  const closed = link === "gone" || link === "full";
  const seated = room ? room.you !== null && room.phase !== "over" : null;
  // La portada ofrece volver mientras haya algo a lo que volver.
  useEffect(() => {
    if (link === "gone" || seated === false) forgetRoom(code);
    else if (seated) rememberRoom(code);
  }, [link, seated, code]);

  if (closed || !room)
    return (
      <main className="menu lobby">
        <div className="masthead">
          <h1>{closed ? "No se puede entrar" : "Entrando"}</h1>
          <p>
            {link === "gone" && "Esta sala no existe o ya se ha borrado. Pide otro enlace."}
            {link === "full" && "Hay demasiados dispositivos en esta sala."}
            {link === "lost" && "El servidor no contesta. Se sigue intentando."}
            {link === "connecting" && "Buscando la sala."}
          </p>
        </div>
        <div className="start">
          <button type="button" onClick={onExit}>
            Volver al inicio
          </button>
        </div>
      </main>
    );
  const exits = { onExit, onRules };
  const shown = ended ?? room;
  return shown.view ? (
    <OnlineGame
      key={games}
      code={code}
      online={{ ...online, room: shown }}
      view={shown.view}
      {...exits}
    />
  ) : (
    <Lobby code={code} online={{ ...online, room }} {...exits} />
  );
}

const STUCK_TEXT = "Sin conexión. Si sales ahora, tu demonio seguirá ocupado en la revancha.";

type Entered = OnlineRoom & { room: RoomView };

function OnlineGame({
  code,
  online,
  view,
  onExit,
  onRules,
}: Exits & { code: string; online: Entered; view: GameView }) {
  const game = useOnlineMatch(online, view);
  const [warned, setWarned] = useState(false);
  const exit = () => {
    // Con la partida acabada, irse es dejar el demonio libre para la revancha.
    if (game.over) {
      if (!online.send({ type: "leave" }) && !warned) return setWarned(true);
      forgetRoom(code);
    }
    onExit();
  };
  const error = warned && game.online?.lost ? STUCK_TEXT : game.error;
  return (
    <Game
      game={{ ...game, error }}
      room={code}
      onExit={exit}
      onRules={onRules}
      onRematch={online.rematch}
    />
  );
}

function Lobby({ code, online, onExit, onRules }: Exits & { code: string; online: Entered }) {
  const { room, link, error, send } = online;
  const { phase, seats, you, skill } = room;
  const [name, setName] = useState(nickname);
  const [missing, setMissing] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const waiting = phase === "lobby";
  // Se puede llegar desde el final de una partida, a media página.
  useLayoutEffect(() => {
    window.scrollTo(0, 0);
  }, []);
  const mine = you === null ? null : seats[you];
  const free = seats.filter((seat) => seat.name === null).length;

  const sit = (faction: FactionId) => {
    if (mine?.faction === faction) return send({ type: "leave" });
    if (!cleanName(name)) {
      setMissing(true);
      input.current?.focus();
      return;
    }
    send({ type: "sit", faction, name });
  };
  const rename = () => {
    const clean = cleanName(name);
    if (!clean) return;
    saveNickname(clean);
    if (mine && mine.name !== clean) send({ type: "sit", faction: mine.faction, name: clean });
  };

  return (
    <main className="menu lobby">
      <div className="masthead">
        <h1>{waiting ? "Sala de espera" : "Partida en marcha"}</h1>
        <p>
          {phase === "over"
            ? "Esta partida ya ha terminado."
            : waiting
              ? "Cada turno dura 3 minutos. Si alguien se va, la IA juega por él hasta que vuelva."
              : "Puedes relevar a la IA: elige un demonio libre y sigue su partida."}
        </p>
      </div>

      {waiting && <Share code={code} />}
      {phase !== "over" && (
        <>
          <label className="field">
            <span>Tu apodo</span>
            <input
              ref={input}
              value={name}
              maxLength={MAX_NAME}
              autoComplete="nickname"
              aria-invalid={missing}
              onChange={(event) => {
                setName(event.target.value);
                setMissing(false);
              }}
              onBlur={rename}
              onKeyDown={(event) => event.key === "Enter" && event.currentTarget.blur()}
            />
            {missing && <small>Escribe tu apodo antes de elegir demonio.</small>}
          </label>
          <fieldset className="demons">
            <legend>{mine ? "Este es tu demonio. Puedes cambiarlo." : "Elige tu demonio."}</legend>
            {FACTION_IDS.map((faction) => {
              const seat = seats.find((other) => other.faction === faction);
              if (!seat) return null;
              const { name: demon, passive } = FACTION_TEXT[faction];
              const isMine = seat === mine;
              return (
                <button
                  key={faction}
                  type="button"
                  className={`demon of-${faction}`}
                  aria-pressed={isMine}
                  disabled={!isMine && seat.name !== null}
                  onClick={() => sit(faction)}
                >
                  <Portrait faction={faction} />
                  <span>
                    <b>{demon}</b>
                    <small>{passive}</small>
                  </span>
                  <em>{seat.name === null ? "Libre" : seatText(seat).join(", ")}</em>
                </button>
              );
            })}
          </fieldset>
        </>
      )}
      {waiting && free > 0 && (
        <fieldset disabled={!mine}>
          <legend>
            La IA jugará con {plural(free, "demonio", "demonios")}. {SKILL_TEXT[skill].detail}
          </legend>
          <div className="segments">
            {SKILLS.map((id) => (
              <button
                key={id}
                type="button"
                aria-pressed={id === skill}
                onClick={() => send({ type: "skill", skill: id })}
              >
                {SKILL_TEXT[id].name}
              </button>
            ))}
          </div>
        </fieldset>
      )}
      <p className="problem" role="alert">
        {link === "open" ? error : LOST_TEXT}
      </p>
      <div className="start">
        {waiting && (
          <button
            type="button"
            className="primary"
            disabled={!mine}
            onClick={() => send({ type: "start" })}
          >
            {mine ? "Empezar partida" : "Elige antes un demonio"}
          </button>
        )}
        <button
          type="button"
          onClick={() => {
            if (mine) send({ type: "leave" });
            forgetRoom(code);
            onExit();
          }}
        >
          Salir de la sala
        </button>
        <button type="button" onClick={onRules}>
          Cómo se juega
        </button>
      </div>
    </main>
  );
}

function Share({ code }: { code: string }) {
  const link = `${location.origin}${location.pathname}${hashOf(code)}`;
  const [result, setResult] = useState<"copied" | "failed" | null>(null);
  const field = useRef<HTMLInputElement>(null);
  const share = async () => {
    try {
      // En el móvil se abre el menú de compartir; en el ordenador se copia.
      if (navigator.share && matchMedia("(pointer: coarse)").matches) {
        await navigator.share({ title: "Circular Hell", url: link });
        return;
      }
      await navigator.clipboard.writeText(link);
      setResult("copied");
    } catch (error) {
      // Cerrar el menú de compartir no es un fallo.
      if (error instanceof DOMException && error.name === "AbortError") return;
      // Sin https el navegador no deja copiar: pasa al jugar en la red de casa.
      setResult("failed");
      field.current?.select();
    }
  };
  return (
    <div className="field share">
      <label htmlFor="enlace">Enlace para entrar en la sala</label>
      <input id="enlace" ref={field} readOnly value={link} onFocus={(e) => e.target.select()} />
      <button type="button" onClick={share}>
        {result === "copied" ? "Enlace copiado" : "Compartir enlace"}
      </button>
      {result === "failed" && (
        <small role="alert">Este navegador no deja copiarlo. Copia el enlace a mano.</small>
      )}
    </div>
  );
}
