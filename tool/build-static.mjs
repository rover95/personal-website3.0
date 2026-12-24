import { execFileSync } from "node:child_process";
import { copyFileSync, existsSync, readdirSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";

const require = createRequire(import.meta.url);
execFileSync(process.execPath, [require.resolve("next/dist/bin/next"), "build"], {
  env: { ...process.env, STATIC_EXPORT: "1" },
  stdio: "inherit",
});

// On Windows Next can emit route/__next.route/__PAGE__.txt while its router
// prefetches route/__next.route.__PAGE__.txt. Keep both URLs available.
for (const entry of readdirSync("out", { withFileTypes: true })) {
  if (!entry.isDirectory()) continue;
  const prefix = join("out", entry.name, "__next." + entry.name);
  const nested = join(prefix, "__PAGE__.txt");
  const flat = prefix + ".__PAGE__.txt";
  if (existsSync(nested) && !existsSync(flat)) copyFileSync(nested, flat);
}
