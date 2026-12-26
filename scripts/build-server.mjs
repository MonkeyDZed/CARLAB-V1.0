// Compile le serveur Hono + domaine en un seul fichier ESM autonome.
// Le runtime reste Node.js 24 (node:sqlite) ; le front `dist/` est servi à côté.
import { build } from "esbuild";
import { mkdirSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const outfile = join(ROOT, "dist-server", "server.mjs");
mkdirSync(dirname(outfile), { recursive: true });

await build({
  absWorkingDir: ROOT,
  entryPoints: ["server/index.ts"],
  outfile,
  bundle: true,
  platform: "node",
  format: "esm",
  target: "node24",
  sourcemap: false,
  legalComments: "none",
  logLevel: "info",
});

console.log(`Serveur compilé : ${outfile}`);
