import { existsSync, mkdirSync, copyFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join, resolve } from "node:path";

/**
 * Dossier de données de l'application (hors dossier d'installation / dépôt) :
 * - Windows : %LOCALAPPDATA%\CARLAB-Atelier
 * - macOS   : ~/Library/Application Support/CARLAB-Atelier
 * - Linux   : ~/.local/share/CARLAB-Atelier (ou $XDG_DATA_HOME/CARLAB-Atelier)
 * Surchargeable par CARLAB_DATA_DIR (utile en dev/tests).
 *
 * Note : `%LOCALAPPDATA%\CARLAB` est déjà utilisé par une autre application
 * CARLAB présente sur ce poste ; on utilise un dossier distinct pour ne
 * jamais écraser ses données.
 */
export const DATA_DIR_NAME = "CARLAB-Atelier";

export function defaultDataDir(
  env: NodeJS.ProcessEnv = process.env,
  platform: NodeJS.Platform = process.platform
): string {
  const custom = env.CARLAB_DATA_DIR?.trim();
  if (custom) return resolve(custom);
  if (platform === "win32") {
    const base = env.LOCALAPPDATA?.trim() || env.APPDATA?.trim() || join(homedir(), "AppData", "Local");
    return join(base, DATA_DIR_NAME);
  }
  if (platform === "darwin") return join(homedir(), "Library", "Application Support", DATA_DIR_NAME);
  const xdg = env.XDG_DATA_HOME?.trim() || join(homedir(), ".local", "share");
  return join(xdg, DATA_DIR_NAME);
}

/** Chemin complet de la base SQLite (CARLAB_DB prioritaire, sinon dossier de données). */
export function resolveDbPath(
  env: NodeJS.ProcessEnv = process.env,
  platform: NodeJS.Platform = process.platform
): string {
  const custom = env.CARLAB_DB?.trim();
  if (custom) return resolve(custom);
  return join(defaultDataDir(env, platform), "carlab.db");
}

export function backupsDirFor(dbPath: string): string {
  return join(dirname(dbPath), "backups");
}

export function resolveBackupsDir(
  env: NodeJS.ProcessEnv = process.env,
  platform: NodeJS.Platform = process.platform
): string {
  return backupsDirFor(resolveDbPath(env, platform));
}

/**
 * Premier lancement après mise à jour : reprend l'ancienne base locale
 * (`data/carlab.db` du dépôt) si la nouvelle base n'existe pas encore.
 * Copie aussi -wal/-shm pour ne pas perdre les écritures non checkpointées.
 */
export function migrateLegacyDatabase(targetPath: string, legacyPath: string): boolean {
  if (existsSync(targetPath) || !existsSync(legacyPath)) return false;
  mkdirSync(dirname(targetPath), { recursive: true });
  copyFileSync(legacyPath, targetPath);
  for (const suffix of ["-wal", "-shm"]) {
    if (existsSync(legacyPath + suffix)) copyFileSync(legacyPath + suffix, targetPath + suffix);
  }
  return true;
}
