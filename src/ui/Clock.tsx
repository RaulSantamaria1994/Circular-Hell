import { useEffect, useState } from "react";

export const clockText = (ms: number) => {
  const seconds = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
};

/** Lo que falta hasta esa hora. No lo lee el lector de pantalla: el aviso suena al acabarse. */
export function Clock({ until }: { until: number }) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(timer);
  }, []);
  const left = until - now;
  return (
    <span className={`clock${left <= 15_000 ? " late" : ""}`} aria-hidden="true">
      {clockText(left)}
    </span>
  );
}
