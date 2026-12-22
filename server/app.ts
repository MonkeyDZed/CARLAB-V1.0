import { Hono } from "hono";
import { today } from "../src/domain/dates";
import { normalizeImport, serializeState } from "../src/domain/migrate";
import { getMeta, readState, writeState, type DB } from "./db";

/** Application HTTP (sans réseau) : testable via app.request() dans Vitest. */
export function createApp(db: DB): Hono {
  const app = new Hono();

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

  return app;
}
