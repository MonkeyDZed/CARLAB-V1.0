import type { AppState } from "../domain/types";

export async function getState(): Promise<AppState> {
  const r = await fetch("/api/state");
  if (!r.ok) throw new Error(`GET /api/state : ${r.status}`);
  return r.json();
}

export async function putState(s: AppState): Promise<void> {
  const r = await fetch("/api/state", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(s),
  });
  if (!r.ok) throw new Error(`PUT /api/state : ${r.status}`);
}

export const exportUrl = "/api/export";
