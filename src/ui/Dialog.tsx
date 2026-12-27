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
    >
      <h2>{title}</h2>
      {children}
    </dialog>
  );
}
