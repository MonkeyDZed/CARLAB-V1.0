// Injecte un identifiant de cache dans dist/sw.js à partir du contenu de dist/.
// Chaque nouveau build invalide ainsi l'ancien cache statique du service worker.
import { createHash } from "node:crypto";
import { existsSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const DIST = join(ROOT, "dist");
const SW = join(DIST, "sw.js");

if (!existsSync(SW)) {
  console.error(`sw.js introuvable dans ${DIST} : lance d'abord vite build.`);
  process.exit(1);
}

const files = [];
function walk(dir) {
  for (const name of readdirSync(dir).sort()) {
    const full = join(dir, name);
    const st = statSync(full);
    if (st.isDirectory()) walk(full);
    else files.push(full);
  }
}
walk(DIST);

const hash = createHash("sha256");
for (const file of files) {
  const rel = relative(DIST, file).replaceAll("\\", "/");
  if (rel === "sw.js") continue;
  hash.update(rel);
  hash.update("\0");
  hash.update(readFileSync(file));
  hash.update("\0");
}
const id = hash.digest("hex").slice(0, 10);

let sw = readFileSync(SW, "utf8");
if (!sw.includes("__CACHE_VERSION__")) {
  console.warn("sw.js : placeholder __CACHE_VERSION__ absent (déjà estampillé ?).");
} else {
  sw = sw.replaceAll("__CACHE_VERSION__", id);
  writeFileSync(SW, sw, "utf8");
  console.log(`sw.js estampillé : cache carlab-static-${id}`);
}
