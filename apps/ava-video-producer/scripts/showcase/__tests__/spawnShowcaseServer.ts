import { type ChildProcessByStdio, spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { LicenseFixtures } from "../../../tests/LicenseFixtures";
import type { Readable } from "node:stream";

const APP_ROOT = fileURLToPath(new URL("../../../", import.meta.url));

/**
 * Starts the server of `pnpm showcase` with an inert license key. With
 * `reusesBuild` the server serves the site already on disk and builds none.
 */
export function spawnShowcaseServer({
  port,
  keyFile,
  reusesBuild = false,
}: Readonly<{
  port: number;
  keyFile: string;
  reusesBuild?: boolean;
}>): ChildProcessByStdio<null, Readable, Readable> {
  return spawn(
    process.execPath,
    [
      "--import",
      "tsx",
      "--import",
      "./scripts/yaml/registerYaml.ts",
      ...(reusesBuild
        ? ["--import", new URL("./reuseBuiltShowcase.ts", import.meta.url).href]
        : []),
      "scripts/showcase/server/server.ts",
    ],
    {
      cwd: APP_ROOT,
      env: {
        ...LicenseFixtures.licenseTestEnvironment(keyFile),
        PORT: String(port),
      },
      stdio: ["ignore", "pipe", "pipe"],
    },
  );
}
