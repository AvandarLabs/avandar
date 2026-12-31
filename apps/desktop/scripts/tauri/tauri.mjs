/*
 * Runs the Tauri CLI with an isolated identity for local development. A build
 * or dev run gets the same public values as Vite: the repository's `.env` files
 * for its mode, with a value from the environment winning. Cargo reads no
 * `.env` file by itself. Never print a value here.
 */

import { spawnSync } from "node:child_process";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { loadEnv } from "vite";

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

const modeByCommand = new Map([
  ["build", "production"],
  ["dev", "development"],
]);
const mode = modeByCommand.get(command);
const repoRoot = fileURLToPath(new URL("../../../../", import.meta.url));
const publicValues =
  mode === undefined
    ? {}
    : loadEnv(mode, repoRoot, ["VITE_", "AVANDAR_DESKTOP_"]);

const result = spawnSync(
  process.execPath,
  [require.resolve("@tauri-apps/cli/tauri.js"), ...args],
  { stdio: "inherit", env: { ...process.env, ...publicValues } },
);
process.exitCode = result.status ?? 1;
