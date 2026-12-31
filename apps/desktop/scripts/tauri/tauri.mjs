/* Runs the Tauri CLI with an isolated identity for local development. */

import { spawnSync } from "node:child_process";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const args = process.argv.slice(2);
const separator = args.indexOf("--");
const commandArgs = separator === -1 ? args : args.slice(0, separator);
const command = commandArgs.find((argument) => !argument.startsWith("-"));

if (command === "dev") {
  const config = fileURLToPath(
    new URL("../../src-tauri/tauri.dev.conf.json", import.meta.url),
  );
  args.splice(
    separator === -1 ? args.length : separator,
    0,
    "--config",
    config,
  );
}

const result = spawnSync(
  process.execPath,
  [require.resolve("@tauri-apps/cli/tauri.js"), ...args],
  { stdio: "inherit" },
);
process.exitCode = result.status ?? 1;
