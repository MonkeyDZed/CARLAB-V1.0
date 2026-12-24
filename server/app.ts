import { Hono } from "hono";
import { existsSync } from "node:fs";
import { readFile, stat } from "node:fs/promises";
import { extname, join, resolve, sep } from "node:path";
import { today } from "../src/domain/dates";
import { normalizeImport, serializeState } from "../src/domain/migrate";
import { createBackup, isBackupName, listBackups, restoreBackup } from "./backup";
import { getMeta, readState, writeState, type DB } from "./db";
import { resolveBackupsDir } from "./paths";

export interface AppOptions {
  /** Dossier des sauvegardes (par défaut: dossier de données CARLAB/backups). */
  backupsDir?: string;
  /** Dossier du front construit (dist/). Si fourni, Hono sert l'app et fait le fallback SPA. */
  staticDir?: string;
}

const MIME: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".webmanifest": "application/manifest+json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".ico": "image/x-icon",
  ".txt": "text/plain; charset=utf-8",
  ".map": "application/json; charset=utf-8",
  ".woff2": "font/woff2",
};

function mimeFor(file: string): string {
  return MIME[extname(file).toLowerCase()] ?? "application/octet-stream";
}

function cacheControl(rel: string): string {
  if (rel.startsWith("assets/")) return "public, max-age=31536000, immutable";
  if (rel === "index.html" || rel === "sw.js" || rel === "manifest.webmanifest") return "no-cache";
  return "public, max-age=3600";
}

/** Application HTTP (sans réseau) : testable via app.request() dans Vitest. */
export function createApp(db: DB, options: AppOptions = {}): Hono {
  const app = new Hono();
  const backupsDir = options.backupsDir ?? resolveBackupsDir();

  app.get("/api/health", (c) => c.json({ ok: true, version: getMeta(db, "version") }));

  app.get("/api/state", (c) => c.json(readState(db)));

  app.put("/api/state", async (c) => {
    const body = await c.req.json().catch(() => null);
    try {
      const state = normalizeImport(body);
      writeState(db, state);
      return c.json({ ok: true, orders: state.orders.length });
    } catch (e) {
      return c.json({ error: (e as Error).message }, 400);
    }
  });

  app.get("/api/export", (c) => {
    c.header("Content-Type", "application/json");
    c.header("Content-Disposition", `attachment; filename="carlab-sauvegarde-${today()}.json"`);
    return c.body(serializeState(readState(db)));
  });

  app.get("/api/backups", (c) => c.json({ dir: backupsDir, backups: listBackups(backupsDir) }));

  app.post("/api/backups", (c) => {
    try {
      const backup = createBackup(db, backupsDir);
      return c.json({ ok: true, backup });
    } catch (e) {
      return c.json({ error: (e as Error).message }, 500);
    }
  });

  app.post("/api/backups/restore", async (c) => {
    const body = (await c.req.json().catch(() => null)) as { name?: unknown } | null;
    const name = typeof body?.name === "string" ? body.name : "";
    if (!name || !isBackupName(name) || name.includes("..") || name.includes("/") || name.includes("\\")) {
      return c.json({ error: "Nom de sauvegarde invalide." }, 400);
    }
    const file = join(backupsDir, name);
    if (!existsSync(file)) return c.json({ error: "Sauvegarde introuvable." }, 404);
    try {
      // Filet de sécurité : on garde l'état courant avant de le remplacer.
      const safety = createBackup(db, backupsDir);
      const state = restoreBackup(db, file);
      return c.json({ ok: true, restored: name, safetyBackup: safety.name, orders: state.orders.length });
    } catch (e) {
      return c.json({ error: (e as Error).message }, 400);
    }
  });

  const staticDir = options.staticDir ? resolve(options.staticDir) : null;
  if (staticDir && existsSync(join(staticDir, "index.html"))) {
    app.get("*", async (c) => {
      if (c.req.path.startsWith("/api/")) return c.json({ error: "Not found" }, 404);
      let rel: string;
      try {
        rel = decodeURIComponent(c.req.path).replace(/^\/+/, "");
      } catch {
        return c.text("Requête invalide", 400);
      }
      const file = resolve(staticDir, rel || "index.html");
      if (file !== staticDir && !file.startsWith(staticDir + sep)) return c.text("Interdit", 403);

      try {
        const info = await stat(file);
        if (info.isFile()) {
          const data = await readFile(file);
          return new Response(new Uint8Array(data), {
            status: 200,
            headers: {
              "Content-Type": mimeFor(file),
              "Cache-Control": cacheControl(rel),
            },
          });
        }
      } catch {
        // Fichier absent : asset manquant ou route SPA.
      }

      // Un asset avec extension absent ne doit pas renvoyer du HTML en 200.
      if (extname(rel)) return c.text("Not found", 404);

      const index = await readFile(join(staticDir, "index.html"));
      return new Response(new Uint8Array(index), {
        status: 200,
        headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-cache" },
      });
    });
  }

  return app;
}
