import { DatabaseSync } from "node:sqlite";
import { existsSync, mkdirSync, readdirSync, statSync, unlinkSync } from "node:fs";
import { join } from "node:path";
import type { AppState } from "../src/domain/types";
import { checkIntegrity, hasState, readState, vacuumInto, writeState, type DB } from "./db";

export interface BackupInfo {
  name: string;
  size: number;
  createdAt: string;
}

const BACKUP_RE = /^carlab-(\d{4})-(\d{2})-(\d{2})_(\d{2})-(\d{2})-(\d{2})-(\d{3})(?:-\d+)?\.db$/;

export const isBackupName = (name: string): boolean =>
  BACKUP_RE.test(name) || /^carlab-pre-migration-.+\.db$/.test(name);

function pad(n: number, len = 2): string {
  return String(n).padStart(len, "0");
}

function stamp(d = new Date()): string {
  return (
    `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}_` +
    `${pad(d.getHours())}-${pad(d.getMinutes())}-${pad(d.getSeconds())}-${pad(d.getMilliseconds(), 3)}`
  );
}

function toInfo(dir: string, name: string): BackupInfo {
  const st = statSync(join(dir, name));
  return { name, size: st.size, createdAt: st.mtime.toISOString() };
}

/** Liste les sauvegardes, de la plus récente à la plus ancienne. */
export function listBackups(dir: string): BackupInfo[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter(isBackupName)
    .map((name) => toInfo(dir, name))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.name.localeCompare(a.name));
}

/**
 * Crée une copie cohérente de la base via `VACUUM INTO` (sûr même en WAL,
 * contrairement à une simple copie de fichier). Applique la rotation.
 */
export function createBackup(db: DB, dir: string, opts: { keep?: number } = {}): BackupInfo {
  mkdirSync(dir, { recursive: true });
  const base = `carlab-${stamp()}`;
  let name = `${base}.db`;
  let n = 1;
  while (existsSync(join(dir, name))) name = `${base}-${n++}.db`;
  vacuumInto(db, join(dir, name));
  rotateBackups(dir, opts.keep ?? 30);
  return toInfo(dir, name);
}

function rotateBackups(dir: string, keep: number): void {
  // Les sauvegardes pré-migration ne sont jamais supprimées automatiquement.
  const backups = listBackups(dir).filter((b) => !b.name.startsWith("carlab-pre-migration-"));
  for (const old of backups.slice(Math.max(0, keep))) {
    try {
      unlinkSync(join(dir, old.name));
    } catch {
      // Rotation best-effort : ne jamais faire échouer une sauvegarde pour ça.
    }
  }
}

/** Restaure une sauvegarde dans la base ouverte (remplacement logique transactionnel). */
export function restoreBackup(db: DB, backupPath: string): AppState {
  if (!existsSync(backupPath)) throw new Error("Sauvegarde introuvable.");
  const src = new DatabaseSync(backupPath);
  try {
    if (!checkIntegrity(src).ok) throw new Error("Sauvegarde corrompue (contrôle d'intégrité en échec).");
    let valid = false;
    try {
      valid = hasState(src);
    } catch {
      valid = false;
    }
    if (!valid) throw new Error("Ce fichier n'est pas une sauvegarde CARLAB valide.");
    const state = readState(src);
    writeState(db, state);
    return state;
  } catch (e) {
    const msg = (e as Error).message;
    if (msg.startsWith("Sauvegarde") || msg.startsWith("Ce fichier")) throw e;
    throw new Error(`Sauvegarde illisible : ${msg}`);
  } finally {
    src.close();
  }
}
