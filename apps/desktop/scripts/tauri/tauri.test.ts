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
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it } from "vitest";

const DESKTOP_ROOT = fileURLToPath(new URL("../../", import.meta.url));
const REPO_ROOT = join(DESKTOP_ROOT, "../..");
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
  const standin = [
    "console.log(JSON.stringify(process.argv.slice(2)));",
    'require("node:fs").writeFileSync(',
    "  process.env.STANDIN_ENV_FILE,",
    "  JSON.stringify(process.env),",
    ");",
    "",
  ].join("\n");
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

function _linkVite(directory: string): void {
  symlinkSync(
    realpathSync(join(REPO_ROOT, "node_modules/vite")),
    join(directory, "node_modules/vite"),
    "junction",
  );
}

type ForwardedConfig = { args: string[]; identifier: string };

type EntryRun = ForwardedConfig & {
  cliEnv: Readonly<Record<string, string | undefined>>;
  printed: string;
};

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

function _runEntry(
  options: Readonly<{
    command: string;
    envFiles?: Readonly<Record<string, string>>;
    env?: Readonly<Record<string, string>>;
  }>,
): EntryRun {
  const { command } = options;
  const repoRoot = mkdtempSync(join(tmpdir(), "avandar-tauri-entry-"));
  tempDirs.push(repoRoot);
  const directory = join(repoRoot, "apps/desktop");
  const envFile = join(repoRoot, "standin-env.json");
  const binDirectory = _writeStandinCli(directory);
  _linkVite(directory);
  _copyTauriEntryFiles(directory);
  Object.entries(options.envFiles ?? {}).forEach(([name, content]) => {
    writeFileSync(join(repoRoot, name), content);
  });
  const packageJson = JSON.parse(
    readFileSync(join(DESKTOP_ROOT, "package.json"), "utf8"),
  ) as { scripts: { tauri: string } };
  const result = spawnSync(`${packageJson.scripts.tauri} ${command}`, {
    cwd: directory,
    shell: true,
    encoding: "utf8",
    env: {
      PATH: [binDirectory, dirname(process.execPath)].join(delimiter),
      STANDIN_ENV_FILE: envFile,
      ...options.env,
    },
  });
  expect(result.status, result.stderr).toBe(0);
  return {
    ..._readForwardedConfig({ directory, stdout: result.stdout }),
    cliEnv: JSON.parse(readFileSync(envFile, "utf8")),
    printed: `${result.stdout}${result.stderr}`,
  };
}

describe("Tauri package entry", () => {
  it("gives normal development its own application identifier", () => {
    expect(_runEntry({ command: "dev" }).identifier).toBe(
      "com.avandarlabs.desktop.dev",
    );
  });

  it("keeps installed builds on the production application identifier", () => {
    const result = _runEntry({ command: "build --debug" });
    expect(result.identifier).toBe("com.avandarlabs.desktop");
    expect(result.args).toEqual(["build", "--debug"]);
  });

  it("applies development config before forwarding application arguments", () => {
    const result = _runEntry({ command: "-v dev -- --example" });
    expect(result.identifier).toBe("com.avandarlabs.desktop.dev");
    expect(result.args.slice(-2)).toEqual(["--", "--example"]);
  });
});

describe("Tauri package environment", () => {
  const envFiles = {
    ".env": [
      "VITE_APP_URL=https://shared.example.invalid",
      "PRIVATE_SCRIPT_KEY=made-up-private-value",
      "",
    ].join("\n"),
    ".env.development": [
      "VITE_SUPABASE_API_URL=http://127.0.0.1:1111",
      "AVANDAR_DESKTOP_OAUTH_CLIENT_ID=made-up-development-id",
      "",
    ].join("\n"),
    ".env.production": [
      "VITE_SUPABASE_API_URL=https://production.example.invalid",
      "AVANDAR_DESKTOP_OAUTH_CLIENT_ID=made-up-production-id",
      "",
    ].join("\n"),
  };

  it.each([
    {
      command: "dev",
      apiUrl: "http://127.0.0.1:1111",
      clientId: "made-up-development-id",
    },
    {
      command: "build",
      apiUrl: "https://production.example.invalid",
      clientId: "made-up-production-id",
    },
  ])(
    "gives $command the values of its own mode without printing them",
    ({ command, apiUrl, clientId }) => {
      const { cliEnv, printed } = _runEntry({ command, envFiles });
      expect(cliEnv.VITE_SUPABASE_API_URL).toBe(apiUrl);
      expect(cliEnv.AVANDAR_DESKTOP_OAUTH_CLIENT_ID).toBe(clientId);
      expect(cliEnv.VITE_APP_URL).toBe("https://shared.example.invalid");
      expect(cliEnv.PRIVATE_SCRIPT_KEY).toBeUndefined();
      expect(printed).not.toContain(apiUrl);
      expect(printed).not.toContain(clientId);
    },
  );

  it("lets a value that is already in the environment win", () => {
    const { cliEnv, printed } = _runEntry({
      command: "build",
      envFiles,
      env: { AVANDAR_DESKTOP_OAUTH_CLIENT_ID: "made-up-ambient-id" },
    });
    expect(cliEnv.AVANDAR_DESKTOP_OAUTH_CLIENT_ID).toBe("made-up-ambient-id");
    expect(cliEnv.VITE_SUPABASE_API_URL).toBe(
      "https://production.example.invalid",
    );
    expect(printed).not.toContain("made-up-ambient-id");
  });
});
