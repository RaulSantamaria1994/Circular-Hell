import { useState } from "react";
import { setVolume, volumeNow } from "./audio.ts";
import { Dialog } from "./Dialog.tsx";
import { play } from "./sound.ts";

const CHANNELS = [
  ["effects", "Efectos", "Dados, cartas, fichas y avisos."],
  ["ambience", "Ambiente", "Lava y fuego. Se tensa cuando se acerca el final."],
] as const;

/** El volumen de lo que suena. Se cambia al momento, para oírlo mientras se elige. */
export function SoundPanel({ onClose }: { onClose: () => void }) {
  const [volume, setShown] = useState(volumeNow);
  const change = (next: typeof volume) => {
    setVolume(next);
    setShown(next);
  };
  return (
    <Dialog title="Sonido" className="sound" onClose={onClose}>
      {CHANNELS.map(([channel, name, what]) => (
        <label key={channel} className="volume">
          <b>{name}</b>
          <span aria-hidden="true">{Math.round(volume[channel] * 10)}</span>
          <input
            type="range"
            max={10}
            value={Math.round(volume[channel] * 10)}
            disabled={!volume.on}
            onChange={(event) => {
              change({ ...volume, [channel]: event.target.valueAsNumber / 10 });
              if (channel === "effects") play(["card"]);
            }}
          />
          <small>{what}</small>
        </label>
      ))}
      <button type="button" onClick={() => change({ ...volume, on: !volume.on })}>
        {volume.on ? "Silenciar todo" : "Activar el sonido"}
      </button>
      <button type="button" className="primary" onClick={onClose}>
        Volver
      </button>
    </Dialog>
  );
}
