import { LESSON_IDS, LESSONS, type LessonId } from "./guide.ts";

/** Lección de la primera partida: qué es, y qué tocar ahora. */
export function GuidePanel({
  lesson,
  now,
  onRead,
  onStop,
}: {
  lesson: LessonId;
  now: string;
  /** Solo en tu turno: las lecciones que se leen no se pasan mientras juegan otros. */
  onRead?: () => void;
  onStop: () => void;
}) {
  const { title, text, wants } = LESSONS[lesson];
  const last = lesson === LESSON_IDS.at(-1);
  return (
    <section className="guide" aria-label="Guía">
      <header>
        <h2>{title}</h2>
        <small>
          {LESSON_IDS.indexOf(lesson) + 1} de {LESSON_IDS.length}
        </small>
      </header>
      <p className="now" aria-live="polite">
        {now}
      </p>
      <p>{text}</p>
      <div className="row">
        {!wants && onRead && (
          <button type="button" className="primary" onClick={last ? onStop : onRead}>
            {last ? "Seguir sin guía" : "Entendido"}
          </button>
        )}
        {!last && (
          <button type="button" className="quiet" onClick={onStop}>
            Dejar la guía
          </button>
        )}
      </div>
    </section>
  );
}
