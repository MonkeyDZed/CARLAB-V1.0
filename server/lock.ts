import { existsSync, mkdirSync, readFileSync, unlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";

export interface InstanceLock {
  path: string;
  release(): void;
}

function isProcessAlive(pid: number): boolean {
  if (!Number.isInteger(pid) || pid <= 0) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch (e) {
    // EPERM = processus présent mais appartient à un autre utilisateur.
    return (e as NodeJS.ErrnoException).code === "EPERM";
  }
}

/**
 * Verrou d'instance unique basé sur un fichier dans le dossier de données.
 * Empêche deux serveurs d'écrire simultanément dans la même base.
 * Un verrou laissé par un processus mort est automatiquement repris.
 */
export function acquireInstanceLock(dir: string, opts: { pid?: number } = {}): InstanceLock {
  mkdirSync(dir, { recursive: true });
  const path = join(dir, "carlab.lock");
  const pid = opts.pid ?? process.pid;

  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      writeFileSync(path, `${pid}\n`, { encoding: "utf8", flag: "wx" });
      let released = false;
      return {
        path,
        release() {
          if (released) return;
          released = true;
          try {
            const current = Number(readFileSync(path, "utf8").trim().split(/\s+/)[0]);
            if (current === pid) unlinkSync(path);
          } catch {
            // Le verrou a déjà été retiré.
          }
        },
      };
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code !== "EEXIST") throw e;
      const existing = Number(
        readFileSync(path, "utf8")
          .trim()
          .split(/\s+/)[0]
      );
      if (isProcessAlive(existing)) {
        throw new Error(
          `CARLAB est déjà démarré (PID ${existing}). Ferme l'autre instance ou supprime ${path} si c'est une erreur.`
        );
      }
      try {
        unlinkSync(path);
      } catch {
        // Course avec un autre démarrage : la tentative suivante tranchera.
      }
    }
  }
  throw new Error(`Impossible d'acquérir le verrou d'instance (${path}).`);
}
