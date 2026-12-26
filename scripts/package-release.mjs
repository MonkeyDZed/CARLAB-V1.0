// Assemble un dossier de distribution autonome pour Windows :
//   release/CARLAB-Atelier/
//     node.exe, server.mjs, dist/, install-service.ps1, uninstall-service.ps1,
//     carlab-service.ps1, README.md, SERVICE-WINDOWS.md, VERSION.txt
// Usage : node scripts/package-release.mjs [--zip]
import { execFileSync } from "node:child_process";
import {
  copyFileSync,
  cpSync,
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const pkg = JSON.parse(readFileSync(join(ROOT, "package.json"), "utf8"));
const DIST = join(ROOT, "dist");
const SERVER_BUNDLE = join(ROOT, "dist-server", "server.mjs");
const SERVICE_DIR = join(ROOT, "scripts", "service");
const OUT = join(ROOT, "release", "CARLAB-Atelier");

for (const [label, path] of [
  ["dist/index.html", join(DIST, "index.html")],
  ["dist-server/server.mjs", SERVER_BUNDLE],
  ["scripts/service", SERVICE_DIR],
]) {
  if (!existsSync(path)) {
    console.error(`Prérequis manquant : ${label}. Lance \`npm run package\` (build + bundle + assemblage).`);
    process.exit(1);
  }
}
if (process.platform !== "win32") {
  console.error("Ce packaging Windows doit être lancé sous Windows.");
  process.exit(1);
}

rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });

cpSync(DIST, join(OUT, "dist"), { recursive: true });
copyFileSync(SERVER_BUNDLE, join(OUT, "server.mjs"));
copyFileSync(process.execPath, join(OUT, "node.exe"));
for (const f of readdirSync(SERVICE_DIR)) {
  copyFileSync(join(SERVICE_DIR, f), join(OUT, f));
}
copyFileSync(join(ROOT, "README.md"), join(OUT, "README.md"));
if (existsSync(join(ROOT, "docs", "SERVICE-WINDOWS.md"))) {
  copyFileSync(join(ROOT, "docs", "SERVICE-WINDOWS.md"), join(OUT, "SERVICE-WINDOWS.md"));
}
writeFileSync(join(OUT, "VERSION.txt"), `${pkg.name} ${pkg.version}\n`, "utf8");

// Le service worker doit avoir été estampillé par `npm run build`.
const sw = readFileSync(join(OUT, "dist", "sw.js"), "utf8");
if (sw.includes("__CACHE_VERSION__")) {
  console.warn("Attention : dist/sw.js n'est pas estampillé (lance `npm run build`).");
}

console.log(`Release Windows prête : ${OUT}`);
let size = 0;
function addSize(dir) {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    const st = statSync(full);
    if (st.isDirectory()) addSize(full);
    else size += st.size;
  }
}
addSize(OUT);
console.log(`  node.exe + serveur + dist + scripts d'installation (~${Math.round(size / 1024 / 1024)} Mo)`);

if (process.argv.includes("--zip")) {
  const zip = join(ROOT, "release", `CARLAB-Atelier-${pkg.version}-win-x64.zip`);
  rmSync(zip, { force: true });
  execFileSync(
    "powershell.exe",
    [
      "-NoProfile",
      "-Command",
      `Compress-Archive -Path '${OUT}' -DestinationPath '${zip}' -Force`,
    ],
    { stdio: "inherit" }
  );
  console.log(`Archive ZIP : ${zip}`);
}
