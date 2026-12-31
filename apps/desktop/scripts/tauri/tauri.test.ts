/*
 * Runs the package's Tauri command against a stand-in CLI to check which
 * checked-in application configuration a developer actually receives.
 */

import { spawnSync } from "node:child_process";
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it } from "vitest";

const DESKTOP_ROOT = fileURLToPath(new URL("../../", import.meta.url));
const tempDirs: string[] = [];

afterEach(() => {
  tempDirs.splice(0).forEach((directory) => {
    rmSync(directory, { recursive: true, force: true });
  });
});

function _writeStandinCli(directory: string): string {
  const cliDirectory = join(directory, "node_modules/@tauri-apps/cli");
  const binDirectory = join(directory, "bin");
  mkdirSync(cliDirectory, { recursive: true });
  mkdirSync(binDirectory);
  const standin = "console.log(JSON.stringify(process.argv.slice(2)));\n";
  writeFileSync(join(cliDirectory, "tauri.js"), standin);
  writeFileSync(
    join(cliDirectory, "package.json"),
    JSON.stringify({ name: "@tauri-apps/cli", main: "tauri.js" }),
  );
  writeFileSync(
    join(binDirectory, "tauri"),
    `#!/usr/bin/env node\n${standin}`,
    {
      mode: 0o755,
    },
  );
  writeFileSync(
    join(binDirectory, "tauri.cmd"),
    '@node "%~dp0..\\node_modules\\@tauri-apps\\cli\\tauri.js" %*\r\n',
  );
  return binDirectory;
}

function _copyTauriEntryFiles(directory: string): void {
  [
    "scripts/tauri/tauri.mjs",
    "src-tauri/tauri.conf.json",
    "src-tauri/tauri.dev.conf.json",
  ].forEach((relativePath) => {
    const source = join(DESKTOP_ROOT, relativePath);
    if (existsSync(source)) {
      const destination = join(directory, relativePath);
      mkdirSync(dirname(destination), { recursive: true });
      copyFileSync(source, destination);
    }
  });
}

type ForwardedConfig = { args: string[]; identifier: string };

function _readForwardedConfig(
  options: Readonly<{
    directory: string;
    stdout: string;
  }>,
): ForwardedConfig {
  const args = JSON.parse(options.stdout.trim()) as string[];
  let config = JSON.parse(
    readFileSync(join(options.directory, "src-tauri/tauri.conf.json"), "utf8"),
  ) as { identifier: string };
  const forwardedEnd = args.indexOf("--");
  const forwardedArgs =
    forwardedEnd === -1 ? args : args.slice(0, forwardedEnd);
  forwardedArgs.forEach((arg, index) => {
    if (arg === "--config" || arg === "-c") {
      const configPath = forwardedArgs[index + 1];
      if (configPath === undefined) {
        throw new Error("Tauri --config argument is missing a path");
      }
      config = {
        ...config,
        ...JSON.parse(readFileSync(configPath, "utf8")),
      };
    }
  });
  return { args, identifier: config.identifier };
}

function _runEntry(command: string): ForwardedConfig {
  const directory = mkdtempSync(join(tmpdir(), "avandar-tauri-entry-"));
  tempDirs.push(directory);
  const binDirectory = _writeStandinCli(directory);
  _copyTauriEntryFiles(directory);
  const packageJson = JSON.parse(
    readFileSync(join(DESKTOP_ROOT, "package.json"), "utf8"),
  ) as { scripts: { tauri: string } };
  const result = spawnSync(`${packageJson.scripts.tauri} ${command}`, {
    cwd: directory,
    shell: true,
    encoding: "utf8",
    env: {
      PATH: [binDirectory, dirname(process.execPath)].join(delimiter),
    },
  });
  expect(result.status, result.stderr).toBe(0);
  return _readForwardedConfig({
    directory,
    stdout: result.stdout,
  });
}

describe("Tauri package entry", () => {
  it("gives normal development its own application identifier", () => {
    expect(_runEntry("dev").identifier).toBe("com.avandarlabs.desktop.dev");
  });

  it("keeps installed builds on the production application identifier", () => {
    const result = _runEntry("build --debug");
    expect(result.identifier).toBe("com.avandarlabs.desktop");
    expect(result.args).toEqual(["build", "--debug"]);
  });

  it("applies development config before forwarding application arguments", () => {
    const result = _runEntry("-v dev -- --example");
    expect(result.identifier).toBe("com.avandarlabs.desktop.dev");
    expect(result.args.slice(-2)).toEqual(["--", "--example"]);
  });
});
