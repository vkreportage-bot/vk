"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { AlertCircle, X } from "lucide-react";
import { ApiError } from "@/lib/api-error-client";

type ErrorState = { title: string; message: string; details: string[] };

const ErrorDialogContext = createContext<(error: unknown, title?: string) => void>(() => {});

/** Show an error in the admin modal. Accepts an Error, ApiError or string. */
export function useAdminError() {
  return useContext(ErrorDialogContext);
}

export function AdminErrorProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<ErrorState | null>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);

  const showError = useCallback((error: unknown, title = "Impossible d’enregistrer") => {
    const message =
      typeof error === "string"
        ? error
        : error instanceof Error
          ? error.message
          : "Une erreur inattendue est survenue.";
    const details = error instanceof ApiError ? error.details : [];
    setState({ title, message, details });
  }, []);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (state && !dialog.open) dialog.showModal();
    if (!state && dialog.open) dialog.close();
  }, [state]);

  return (
    <ErrorDialogContext.Provider value={showError}>
      {children}
      <dialog
        ref={dialogRef}
        onClose={() => setState(null)}
        onClick={(event) => {
          // Click on the backdrop closes the dialog.
          if (event.target === event.currentTarget) setState(null);
        }}
        aria-labelledby="admin-error-title"
        className="m-auto w-[min(92vw,30rem)] rounded-2xl bg-white p-0 text-black shadow-2xl backdrop:bg-black/40 backdrop:backdrop-blur-[2px]"
      >
        {state ? (
          <div className="p-6">
            <div className="flex items-start gap-3">
              <span className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-full bg-red-50 text-red-700">
                <AlertCircle size={18} />
              </span>
              <div className="min-w-0 flex-1">
                <h2 id="admin-error-title" className="text-base font-semibold">
                  {state.title}
                </h2>
                <p className="mt-1 text-sm text-black/65">{state.message}</p>
              </div>
              <button
                type="button"
                onClick={() => setState(null)}
                aria-label="Fermer"
                className="-mr-2 -mt-2 rounded-full p-2 text-black/40 transition hover:bg-black/5 hover:text-black"
              >
                <X size={16} />
              </button>
            </div>

            {state.details.length ? (
              <ul className="mt-4 space-y-2 rounded-xl bg-black/[0.035] p-4 text-sm">
                {state.details.map((detail) => (
                  <li key={detail} className="flex gap-2">
                    <span aria-hidden className="text-red-700">•</span>
                    <span>{detail}</span>
                  </li>
                ))}
              </ul>
            ) : null}

            <div className="mt-6 flex justify-end">
              <button
                type="button"
                autoFocus
                onClick={() => setState(null)}
                className="min-h-11 rounded-full bg-black px-6 text-sm font-semibold text-white transition hover:bg-black/80"
              >
                Compris
              </button>
            </div>
          </div>
        ) : null}
      </dialog>
    </ErrorDialogContext.Provider>
  );
}
