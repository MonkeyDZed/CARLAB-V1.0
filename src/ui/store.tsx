import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { emptyState, type AppState } from "../domain/types";
import { getState, putState } from "./api";

type SaveStatus = "idle" | "saving" | "saved" | "error";

interface Toast {
  id: number;
  msg: string;
  kind: "ok" | "err";
}

interface StoreValue {
  state: AppState;
  ready: boolean;
  loadError: string | null;
  status: SaveStatus;
  /** Modifie l'état (brouillon cloné) puis sauvegarde sur le serveur. */
  update: (fn: (draft: AppState) => void) => void;
  toast: (msg: string, kind?: "ok" | "err") => void;
}

const StoreCtx = createContext<StoreValue | null>(null);

let toastSeq = 0;

export function StoreProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AppState>(emptyState);
  const [ready, setReady] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [status, setStatus] = useState<SaveStatus>("idle");
  const [toasts, setToasts] = useState<Toast[]>([]);

  const stateRef = useRef(state);
  const pending = useRef<AppState | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const pushToast = (msg: string, kind: "ok" | "err" = "ok") => {
    const id = ++toastSeq;
    setToasts((t) => [...t, { id, msg, kind }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 4000);
  };

  useEffect(() => {
    getState()
      .then((s) => {
        stateRef.current = s;
        setState(s);
      })
      .catch((e: unknown) => setLoadError(e instanceof Error ? e.message : String(e)))
      .finally(() => setReady(true));
  }, []);

  const flush = () => {
    const payload = pending.current;
    if (!payload) return;
    pending.current = null;
    setStatus("saving");
    putState(payload)
      .then(() => setStatus("saved"))
      .catch(() => {
        setStatus("error");
        pushToast("Échec de la sauvegarde serveur", "err");
      });
  };

  const schedule = (next: AppState) => {
    pending.current = next;
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(flush, 400);
  };

  const update = (fn: (draft: AppState) => void) => {
    const next = structuredClone(stateRef.current);
    fn(next);
    stateRef.current = next;
    setState(next);
    schedule(next);
  };

  return (
    <StoreCtx.Provider value={{ state, ready, loadError, status, update, toast: pushToast }}>
      {children}
      <div className="toasts">
        {toasts.map((t) => (
          <div key={t.id} className={`toast ${t.kind}`}>
            {t.msg}
          </div>
        ))}
      </div>
    </StoreCtx.Provider>
  );
}

export function useStore(): StoreValue {
  const ctx = useContext(StoreCtx);
  if (!ctx) throw new Error("useStore doit être utilisé dans <StoreProvider>");
  return ctx;
}
