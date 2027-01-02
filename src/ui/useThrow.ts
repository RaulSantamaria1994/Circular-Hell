import { type MouseEvent, type PointerEvent, useEffect, useRef, useState } from "react";
import { type Die, type Face, faceOf } from "../engine/index.ts";
import { type Cue, type Heard, hear, play, wasHeard } from "./sound.ts";

/** Los dados esperan, se agitan en la mano, ruedan o han caído. */
export type Phase = "ready" | "shaking" | "rolling" | "landed";

/** Cada cuánto cambian de cara los dados que se mueven, en milisegundos. */
const TICK = 80;
/** El dispositivo pide que nada se mueva: los dados caen al soltar. */
const isStill = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
/** En qué paso cae cada dado: uno detrás de otro. */
const landsAt = (index: number) => 4 + index;

/**
 * La cara que enseña un dado. El resultado lo ha decidido el motor: hasta que cae pasan caras de ese
 * dado en un orden fijo, que no dice nada. Agitarlos empieza en blanco, y con «reducir movimiento»
 * se queda así: una cara quieta parecería el resultado.
 */
export function shownFace(
  { unit, face }: Pick<Die, "unit" | "face">,
  index: number,
  phase: Phase,
  tick: number,
): { face: Face | null; thrown: boolean } {
  if (phase === "landed" || (phase === "rolling" && tick >= landsAt(index)))
    return { face, thrown: true };
  if (phase === "ready" || (phase === "shaking" && tick === 0))
    return { face: null, thrown: false };
  return { face: faceOf(unit, ((tick * 5 + index * 3) % 6) + 1, false), thrown: false };
}

export interface Throw {
  phase: Phase;
  tick: number;
  landed: boolean;
  /** Para el botón que tira: se agita al mantenerlo pulsado y se tira al soltar. */
  hold: {
    onPointerDown: (event: PointerEvent) => void;
    onClick: (event: MouseEvent) => void;
    onContextMenu: (event: MouseEvent) => void;
  };
}

/**
 * Tirar los dados de una ronda ya jugada. Una ronda que ya se ha visto aparece con los dados caídos.
 * `next` es lo que hace el mismo botón después.
 */
export function useThrow({
  heard,
  battle,
  round,
  dice,
  cues,
  next,
}: {
  heard: Heard;
  battle: number;
  /** La ronda que se enseña, o `null` si ninguna. */
  round: number | null;
  /** Cuántos dados se tiran, entre los dos bandos. */
  dice: number;
  /** Lo que suena al caer. */
  cues: () => Cue[];
  next: () => void;
}): Throw {
  const fresh = () => ({
    round,
    phase: (round === null || wasHeard(heard, battle, round) ? "landed" : "ready") as Phase,
    tick: 0,
  });
  const [now, setNow] = useState(fresh);
  if (now.round !== round) setNow(fresh());
  const { phase, tick } = now;
  /** Cómo estaban los dados al apoyar el dedo: soltarlo hace lo que decía entonces el botón. */
  const pressed = useRef<Phase | null>(null);
  const go = (to: Phase) => setNow({ round, phase: to, tick: 0 });
  const release = () => {
    play(["dice"]);
    go(isStill() ? "landed" : "rolling");
  };

  const moving = phase === "shaking" || phase === "rolling";
  useEffect(() => {
    if (!moving || isStill()) return;
    const timer = setInterval(() => setNow((last) => ({ ...last, tick: last.tick + 1 })), TICK);
    return () => clearInterval(timer);
  }, [moving]);

  useEffect(() => {
    if (phase === "shaking" && tick % 3 === 0) play(["shake"]);
    if (phase === "rolling" && tick >= landsAt(dice))
      setNow((last) => ({ ...last, phase: "landed" }));
  }, [phase, tick, dice]);

  // Sin lista: lo que suena se calcula al dibujar, y `hear` evita que suene dos veces.
  useEffect(() => {
    if (phase === "landed" && round !== null && hear(heard, battle, round)) play(cues());
  });

  // El dedo puede soltarse fuera del botón.
  useEffect(() => {
    if (phase !== "shaking") return;
    const drop = () => go("ready");
    window.addEventListener("pointerup", release);
    window.addEventListener("pointercancel", drop);
    return () => {
      window.removeEventListener("pointerup", release);
      window.removeEventListener("pointercancel", drop);
    };
  });

  return {
    phase,
    tick,
    landed: phase === "landed",
    hold: {
      onPointerDown: ({ button }) => {
        if (button !== 0) return;
        pressed.current = phase;
        if (phase === "ready") go("shaking");
      },
      onClick: ({ detail }) => {
        // Con el teclado o un lector de pantalla no hay dedo que apoyar.
        const before = detail === 0 ? null : pressed.current;
        if (before === null && phase === "ready") release();
        else if ((before ?? phase) === "rolling") go("landed");
        else if ((before ?? phase) === "landed") next();
      },
      onContextMenu: (event) => {
        if (phase !== "landed") event.preventDefault();
      },
    },
  };
}
