import { type ReactNode, useEffect, useRef } from "react";

interface DialogProps {
  title: string;
  children: ReactNode;
  /** Sin esta función, el diálogo exige una decisión. */
  onClose?: () => void;
  className?: string;
}

export function Dialog({ title, children, onClose, className = "" }: DialogProps) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    // Al abrirse, el navegador elige lo primero que se puede tocar. `autoFocus` llega antes y se pierde.
    dialog?.querySelector<HTMLElement>("[data-autofocus]")?.focus();
    return () => dialog?.close();
  }, []);
  return (
    <dialog
      ref={ref}
      className={`dialog ${className}`}
      aria-label={title}
      onCancel={(event) => {
        event.preventDefault();
        onClose?.();
      }}
      // Con Intro mantenida, el navegador repite el toque: pasaría de un diálogo a otro sin leerlos.
      onKeyDown={(event) => {
        if (event.key === "Enter" && event.repeat) event.preventDefault();
      }}
    >
      <h2>{title}</h2>
      {children}
    </dialog>
  );
}
