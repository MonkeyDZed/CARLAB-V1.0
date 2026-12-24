import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { emptyState, type AppState } from "../domain/types";
import { getState, putState } from "./api";

type SaveStatus = "idle" | "saving" | "saved" | "error";

export interface ToastAction {
  label: string;
  run: () => void;
}

interface Toast {
  id: number;
  msg: string;
  kind: "ok" | "err";
  action?: ToastAction;
}

interface StoreValue {
  state: AppState;
  ready: boolean;
  loadError: string | null;
  status: SaveStatus;
  /** Modifie l'état (brouillon cloné) puis sauvegarde sur le serveur. */
  update: (fn: (draft: AppState) => void) => void;
  /** Recharge l'état depuis le serveur (après restauration d'une sauvegarde). */
  reload: () => Promise<void>;
  toast: (msg: string, kind?: "ok" | "err", action?: ToastAction) => void;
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

  const dismiss = (id: number) => setToasts((t) => t.filter((x) => x.id !== id));

  const pushToast = (msg: string, kind: "ok" | "err" = "ok", action?: ToastAction) => {
    const id = ++toastSeq;
    setToasts((t) => [...t.slice(-3), { id, msg, kind, action }]);
    setTimeout(() => dismiss(id), action ? 6500 : 4000);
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

  // Prévenir avant de fermer l'onglet si une sauvegarde est en attente.
  useEffect(() => {
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      if (pending.current) {
        e.preventDefault();
        e.returnValue = "";
      }
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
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

  const reload = async () => {
    if (timer.current) {
      clearTimeout(timer.current);
      timer.current = null;
    }
    pending.current = null;
    const s = await getState();
    stateRef.current = s;
    setState(s);
    setStatus("idle");
    setLoadError(null);
  };

  return (
    <StoreCtx.Provider value={{ state, ready, loadError, status, update, reload, toast: pushToast }}>
      {children}
      <div className="toasts" role="status" aria-live="polite" aria-atomic="false">
        {toasts.map((t) => (
          <div key={t.id} className={`toast ${t.kind}`}>
            <span className="toast-msg">{t.msg}</span>
            {t.action && (
              <button
                type="button"
                className="toast-action"
                onClick={() => {
                  t.action?.run();
                  dismiss(t.id);
                }}
              >
                {t.action.label}
              </button>
            )}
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
