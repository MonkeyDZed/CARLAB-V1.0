import type { AppState } from "../domain/types";

async function fail(r: Response, prefix: string): Promise<never> {
  let detail = "";
  try {
    const body = (await r.json()) as { error?: string };
    if (body?.error) detail = ` : ${body.error}`;
  } catch {
    // Réponse non JSON.
  }
  throw new Error(`${prefix}${detail}`);
}

export async function getState(): Promise<AppState> {
  const r = await fetch("/api/state");
  if (!r.ok) await fail(r, `GET /api/state : ${r.status}`);
  return r.json();
}

export async function putState(s: AppState): Promise<void> {
  const r = await fetch("/api/state", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(s),
  });
  if (!r.ok) await fail(r, `PUT /api/state : ${r.status}`);
}

export const exportUrl = "/api/export";

export interface BackupInfo {
  name: string;
  size: number;
  createdAt: string;
}

export async function getBackups(): Promise<{ dir: string; backups: BackupInfo[] }> {
  const r = await fetch("/api/backups");
  if (!r.ok) await fail(r, `GET /api/backups : ${r.status}`);
  return r.json();
}

export async function runBackup(): Promise<{ ok: true; backup: BackupInfo }> {
  const r = await fetch("/api/backups", { method: "POST" });
  if (!r.ok) await fail(r, `POST /api/backups : ${r.status}`);
  return r.json();
}

export async function restoreBackup(
  name: string
): Promise<{ ok: true; restored: string; safetyBackup: string; orders: number }> {
  const r = await fetch("/api/backups/restore", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name }),
  });
  if (!r.ok) await fail(r, `Restauration impossible (${r.status})`);
  return r.json();
}
