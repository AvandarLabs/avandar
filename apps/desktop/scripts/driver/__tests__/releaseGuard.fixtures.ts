/*
 * Synthetic bundle, Cargo graph, and cache-key fixtures for release guard and
 * driver isolation unit tests. No real native builds or app launches occur.
 */

import { chmod, mkdir, mkdtemp, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { DriverCacheInputs } from "../buildDriver";

/** Fixture options for creating a synthetic macOS `.app` bundle on disk. */
export type SyntheticBundleOptions = {
  appName?: string;
  bundleIdentifier?: string;
  executableName?: string;
  binaryPayload?: Buffer | string;
  includeInfoPlist?: boolean;
  includeExecutable?: boolean;
  includeResources?: boolean;
  extraFiles?: Readonly<Record<string, Buffer | string>>;
};

/** Creates a temporary directory for a single unit test case. */
export async function makeTempWorkspace(prefix: string): Promise<string> {
  return mkdtemp(join(tmpdir(), prefix));
}

/** Builds a clean XML `Info.plist` for synthetic macOS `.app` fixtures. */
export function makeInfoPlistXml(
  options: Readonly<{ bundleIdentifier: string; executableName: string }>,
): string {
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<plist version="1.0">',
    "<dict>",
    "  <key>CFBundleExecutable</key>",
    `  <string>${options.executableName}</string>`,
    "  <key>CFBundleIdentifier</key>",
    `  <string>${options.bundleIdentifier}</string>`,
    "  <key>CFBundleName</key>",
    "  <string>Avandar</string>",
    "</dict>",
    "</plist>",
  ].join("\n");
}

async function _writeSyntheticExecutable(
  options: Readonly<{
    executablePath: string;
    binaryPayload: Buffer | string | undefined;
  }>,
): Promise<void> {
  const payload =
    options.binaryPayload ??
    Buffer.from(
      "\xfe\xed\xfa\xcfclean-release-macho\0https://tauri.localhost\0",
      "latin1",
    );
  await writeFile(options.executablePath, payload);
  await chmod(options.executablePath, 0o755);
}

/** Creates a synthetic macOS `.app` bundle on disk with customizable parts. */
export async function createSyntheticBundle(
  rootDir: string,
  options: Readonly<SyntheticBundleOptions> = {},
): Promise<string> {
  const appName = options.appName ?? "Avandar.app";
  const bundleIdentifier =
    options.bundleIdentifier ?? "com.avandarlabs.desktop";
  const executableName = options.executableName ?? "avandar-desktop";
  const bundlePath = join(rootDir, appName);
  const contentsDir = join(bundlePath, "Contents");
  const macOsDir = join(contentsDir, "MacOS");
  const resourcesDir = join(contentsDir, "Resources");

  await mkdir(macOsDir, { recursive: true });
  if (options.includeInfoPlist !== false) {
    await writeFile(
      join(contentsDir, "Info.plist"),
      makeInfoPlistXml({ bundleIdentifier, executableName }),
      "utf8",
    );
  }
  if (options.includeExecutable !== false) {
    await _writeSyntheticExecutable({
      executablePath: join(macOsDir, executableName),
      binaryPayload: options.binaryPayload,
    });
  }
  if (options.includeResources !== false) {
    await mkdir(resourcesDir, { recursive: true });
    await writeFile(join(resourcesDir, "icon.icns"), Buffer.from("icns-data"));
  }
  if (options.extraFiles !== undefined) {
    await Promise.all(
      Object.entries(options.extraFiles).map(async ([relativePath, data]) => {
        const targetPath = join(bundlePath, relativePath);
        await mkdir(join(targetPath, ".."), { recursive: true });
        await writeFile(targetPath, data);
      }),
    );
  }
  return bundlePath;
}

/** Creates a synthetic `cargo metadata --format-version 1` JSON payload. */
export function makeCargoMetadataJson(
  extraPackages: readonly string[],
): string {
  const basePackages = [
    { name: "avandar-desktop", version: "0.0.0", id: "avandar-desktop 0.0.0" },
    { name: "tauri", version: "2.11.5", id: "tauri 2.11.5" },
    { name: "duckdb", version: "1.4.1", id: "duckdb 1.4.1" },
  ];
  const added = extraPackages.map((packageName) => {
    return {
      name: packageName,
      version: "1.5.1",
      id: `${packageName} 1.5.1`,
    };
  });
  const packages = [...basePackages, ...added];
  const nodes = packages.map((pkg) => {
    return {
      id: pkg.id,
      dependencies:
        pkg.name === "avandar-desktop"
          ? packages
              .filter((dep) => {
                return dep.name !== "avandar-desktop";
              })
              .map((dep) => {
                return dep.id;
              })
          : [],
    };
  });
  return JSON.stringify({
    version: 1,
    packages,
    resolve: { nodes, root: "avandar-desktop 0.0.0" },
  });
}

/** Returns baseline cache-key inputs for Apple Silicon or Intel builds. */
export function makeCacheInputs(
  overrides: Readonly<Partial<DriverCacheInputs>> = {},
): DriverCacheInputs {
  return {
    target: "aarch64-apple-darwin",
    flavor: "driver",
    toolchainVersion: "rustc 1.95.0 (59807616e 2026-04-14)",
    cargoLockHash: "cargo-lock-sha256-aaa",
    pnpmLockHash: "pnpm-lock-sha256-bbb",
    tauriConfigHash: "tauri-conf-sha256-ccc",
    sourceTreeHash: "source-tree-sha256-ddd",
    frontendDistHash: "frontend-dist-sha256-eee",
    ...overrides,
  };
}

/** Writes minimal host `src-tauri` tree fixtures with target/gen noise. */
export async function writeHostStageFixture(hostDir: string): Promise<void> {
  await mkdir(join(hostDir, "icons"), { recursive: true });
  await mkdir(join(hostDir, "target/debug"), { recursive: true });
  await mkdir(join(hostDir, "gen/schemas"), { recursive: true });
  await Promise.all([
    writeFile(join(hostDir, "icons/icon.icns"), "icon"),
    writeFile(join(hostDir, "target/debug/skip"), "skip"),
    writeFile(join(hostDir, "gen/schemas/skip.json"), "skip"),
  ]);
}

/** Returns a representative host `tauri.conf.json` string for staging tests. */
export function makeHostTauriConfigJson(
  frontendDist: string,
  beforeBuildCommand: unknown = "pnpm --dir ../.. build",
): string {
  return JSON.stringify({
    version: "../package.json",
    identifier: "com.avandarlabs.desktop",
    build: {
      beforeBuildCommand,
      devUrl: "http://127.0.0.1:5173",
      frontendDist,
    },
    app: { security: { capabilities: ["main"] } },
    bundle: { active: true, targets: ["dmg"], icon: ["icons/icon.icns"] },
  });
}

/** Creates a synthetic bundle whose `Contents/MacOS` binary is a symlink. */
export async function createSymlinkedBinaryBundle(
  rootDir: string,
  binaryPayload: Buffer,
): Promise<string> {
  const realBinaryPath = join(rootDir, "external-driver-bin");
  await writeFile(realBinaryPath, binaryPayload);
  await chmod(realBinaryPath, 0o755);
  const bundlePath = await createSyntheticBundle(rootDir, {
    appName: "SymlinkedExec.app",
    includeExecutable: false,
  });
  await symlink(
    realBinaryPath,
    join(bundlePath, "Contents/MacOS/avandar-desktop"),
  );
  return bundlePath;
}

/** Builds unresolved Cargo graph payloads that must fail closed as missing. */
export function makeUnresolvedCargoGraphs(): string[] {
  const noDepsMetadata = JSON.stringify({
    version: 1,
    packages: [
      {
        name: "avandar-desktop",
        version: "0.0.0",
        id: "avandar-desktop 0.0.0",
      },
    ],
    resolve: null,
  });
  const emptyResolveMetadata = JSON.stringify({
    version: 1,
    packages: [
      {
        name: "avandar-desktop",
        version: "0.0.0",
        id: "avandar-desktop 0.0.0",
      },
    ],
    resolve: {
      nodes: [{ id: "avandar-desktop 0.0.0", dependencies: [] }],
      root: "avandar-desktop 0.0.0",
    },
  });
  return [noDepsMetadata, emptyResolveMetadata, "avandar-desktop v0.0.0\n"];
}

/** Builds poisoned release bundle fixtures with expected failure patterns. */
export async function createPoisonedBundleCases(
  dir: string,
): Promise<Array<{ error: RegExp; bundle: string }>> {
  return [
    {
      error: /identifier/i,
      bundle: await createSyntheticBundle(dir, {
        appName: "TestId.app",
        bundleIdentifier: "com.avandarlabs.desktop.test",
      }),
    },
    {
      error: /driver/i,
      bundle: await createSyntheticBundle(dir, {
        appName: "PoisonedAcl.app",
        extraFiles: {
          "Contents/Resources/capabilities/main.json": JSON.stringify({
            identifier: "main",
            permissions: ["core:default", "wdio-webdriver:default"],
          }),
        },
      }),
    },
    {
      error: /development address/i,
      bundle: await createSyntheticBundle(dir, {
        appName: "DevAddress.app",
        extraFiles: {
          "Contents/Resources/index.html":
            '<script src="http://127.0.0.1:5173/src/main.tsx"></script>',
        },
      }),
    },
    {
      error: /development address/i,
      bundle: await createSyntheticBundle(dir, {
        appName: "LocalDomain.app",
        extraFiles: {
          "Contents/Resources/app.js":
            'const url = "https://devbox.local/api";',
        },
      }),
    },
  ];
}

/** Builds incomplete release bundle fixtures missing required evidence. */
export async function createMissingEvidenceCases(
  dir: string,
): Promise<Array<{ error: RegExp; bundle: string }>> {
  return [
    {
      error: /Info\.plist/i,
      bundle: await createSyntheticBundle(dir, {
        appName: "NoPlist.app",
        includeInfoPlist: false,
      }),
    },
    {
      error: /executable/i,
      bundle: await createSyntheticBundle(dir, {
        appName: "NoBinary.app",
        includeExecutable: false,
      }),
    },
    {
      error: /Resources/i,
      bundle: await createSyntheticBundle(dir, {
        appName: "NoResources.app",
        includeResources: false,
      }),
    },
  ];
}

/** Creates clean external capability and frontend dist fixture directories. */
export async function writeCleanExternalReleaseDirs(
  rootDir: string,
): Promise<{ capsDir: string; distDir: string }> {
  const capsDir = join(rootDir, "capabilities");
  const distDir = join(rootDir, "dist");
  await Promise.all([
    mkdir(capsDir, { recursive: true }),
    mkdir(distDir, { recursive: true }),
  ]);
  await Promise.all([
    writeFile(
      join(capsDir, "main.json"),
      JSON.stringify({ identifier: "main", permissions: ["core:default"] }),
    ),
    writeFile(
      join(distDir, "index.html"),
      '<html><script>const api = "https://app.standin.invalid/";</script></html>',
    ),
    writeFile(
      join(distDir, "auth-vendor.js"),
      [
        'const d={url:"http://localhost:9999",storageKey:"supabase.auth.token"};',
        'const g="http://localhost:9999",s="supabase.auth.token";',
        'window.origin!=="null"?this.origin=window.origin:this.origin="http://localhost";',
      ].join(""),
    ),
  ]);
  return { capsDir, distDir };
}

/** Writes tiny Node probe scripts for silent, listening, and crashing runs. */
export async function writeDriverProbeScripts(rootDir: string): Promise<{
  silentScript: string;
  listeningScript: string;
  crashingScript: string;
}> {
  const silentScript = join(rootDir, "silent.mjs");
  const listeningScript = join(rootDir, "listening.mjs");
  const crashingScript = join(rootDir, "crashing.mjs");
  await Promise.all([
    writeFile(silentScript, "setInterval(() => {}, 1000);\n", "utf8"),
    writeFile(
      listeningScript,
      [
        'import net from "node:net";',
        "const port = Number(process.env.TAURI_WEBDRIVER_PORT);",
        "const server = net.createServer();",
        'server.listen(port, "127.0.0.1");',
      ].join("\n"),
      "utf8",
    ),
    writeFile(crashingScript, "process.exit(42);\n", "utf8"),
  ]);
  return { silentScript, listeningScript, crashingScript };
}
