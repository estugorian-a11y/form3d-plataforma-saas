"use client";

import { useEffect, useRef, type ReactNode } from "react";

export function Panel({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);
  return (
    <dialog
      ref={ref}
      className="panel"
      aria-label={title}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => event.target === ref.current && onClose()}
    >
      <div className="panel-body">
        <header className="panel-header">
          <h2>{title}</h2>
          <button type="button" className="button quiet" onClick={onClose}>
            Cerrar
          </button>
        </header>
        {children}
      </div>
    </dialog>
  );
}

/** Pide un segundo clic antes de algo que no se puede deshacer. */
export function confirmLabel(armed: boolean, label: string): string {
  return armed ? "Pulsa otra vez para confirmar" : label;
}
