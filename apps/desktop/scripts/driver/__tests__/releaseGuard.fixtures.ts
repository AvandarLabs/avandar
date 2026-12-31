/*
 * Synthetic bundle, Cargo graph, and cache-key fixtures for release guard and
 * driver isolation unit tests. No real native builds or app launches occur.
 */

import { chmod, mkdir, mkdtemp, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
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
  includeSelfContainedEvidence?: boolean;
  extraFiles?: Readonly<Record<string, Buffer | string>>;
};

const DEFAULT_EVIDENCE_FILES: Readonly<Record<string, string>> = {
  "Contents/Resources/capabilities/main.json": JSON.stringify({
    identifier: "main",
    permissions: ["core:default"],
  }),
  "Contents/Resources/index.html":
    '<html><script type="module" src="/assets/app.js"></script></html>',
  "Contents/Resources/assets/app.js":
    'export const apiUrl = "https://app.standin.invalid/";\n',
};

const POISONED_BUNDLE_SPECS: ReadonlyArray<[RegExp, SyntheticBundleOptions]> = [
  [
    /identifier/i,
    {
      appName: "TestId.app",
      bundleIdentifier: "com.avandarlabs.desktop.test",
    },
  ],
  [
    /driver/i,
    {
      appName: "PoisonedAcl.app",
      extraFiles: {
        "Contents/Resources/capabilities/main.json": JSON.stringify({
          identifier: "main",
          permissions: ["core:default", "wdio-webdriver:default"],
        }),
      },
    },
  ],
  [
    /development address/i,
    {
      appName: "DevAddress.app",
      extraFiles: {
        "Contents/Resources/index.html":
          '<script src="http://127.0.0.1:5173/src/main.tsx"></script>',
      },
    },
  ],
  [
    /development address/i,
    {
      appName: "LocalDomain.app",
      extraFiles: {
        "Contents/Resources/app.js": 'const url = "https://devbox.local/api";',
      },
    },
  ],
];

async function _writeRelativeFiles(
  options: Readonly<{
    rootDir: string;
    files: Readonly<Record<string, Buffer | string>>;
  }>,
): Promise<void> {
  await Promise.all(
    Object.entries(options.files).map(async ([relativePath, data]) => {
      const targetPath = join(options.rootDir, relativePath);
      await mkdir(dirname(targetPath), { recursive: true });
      await writeFile(targetPath, data);
    }),
  );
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

/** Creates a temporary directory for a single unit test case. */
export async function makeTempWorkspace(prefix: string): Promise<string> {
  return mkdtemp(join(tmpdir(), prefix));
}

/** Builds a clean XML `Info.plist` for synthetic macOS `.app` fixtures. */
export function makeInfoPlistXml(
  options: Readonly<{ bundleIdentifier: string; executableName: string }>,
): string {
  return `<?xml version="1.0" encoding="UTF-8"?>
<plist version="1.0">
<dict>
  <key>CFBundleExecutable</key>
  <string>${options.executableName}</string>
  <key>CFBundleIdentifier</key>
  <string>${options.bundleIdentifier}</string>
  <key>CFBundleName</key>
  <string>Avandar</string>
</dict>
</plist>`;
}

/** Creates a synthetic macOS `.app` bundle on disk with customizable parts. */
export async function createSyntheticBundle(
  rootDir: string,
  options: Readonly<SyntheticBundleOptions> = {},
): Promise<string> {
  const {
    appName = "Avandar.app",
    bundleIdentifier = "com.avandarlabs.desktop",
    executableName = "avandar-desktop",
  } = options;
  const bundlePath = join(rootDir, appName);
  const macOsDir = join(bundlePath, "Contents/MacOS");
  await mkdir(macOsDir, { recursive: true });
  if (options.includeExecutable !== false) {
    await _writeSyntheticExecutable({
      executablePath: join(macOsDir, executableName),
      binaryPayload: options.binaryPayload,
    });
  }
  const files: Record<string, Buffer | string> = {
    ...(options.includeInfoPlist !== false
      ? {
          "Contents/Info.plist": makeInfoPlistXml({
            bundleIdentifier,
            executableName,
          }),
        }
      : {}),
    ...(options.includeResources !== false
      ? {
          "Contents/Resources/icon.icns": Buffer.from("icns-data"),
          ...(options.includeSelfContainedEvidence !== false
            ? DEFAULT_EVIDENCE_FILES
            : {}),
        }
      : {}),
    ...options.extraFiles,
  };
  await _writeRelativeFiles({ rootDir: bundlePath, files });
  return bundlePath;
}

/** Creates an icon-only `.app` bundle without in-bundle ACL or HTML files. */
export async function createIconOnlyBundle(
  rootDir: string,
  appName: string = "IconOnly.app",
): Promise<string> {
  return createSyntheticBundle(rootDir, {
    appName,
    includeSelfContainedEvidence: false,
  });
}

/** Creates a synthetic `cargo metadata --format-version 1` JSON payload. */
export function makeCargoMetadataJson(
  extraPackages: readonly string[],
): string {
  const base = [
    { name: "avandar-desktop", version: "0.0.0", id: "avandar-desktop 0.0.0" },
    { name: "tauri", version: "2.11.5", id: "tauri 2.11.5" },
    { name: "duckdb", version: "1.4.1", id: "duckdb 1.4.1" },
  ];
  const packages = [
    ...base,
    ...extraPackages.map((name) => {
      return { name, version: "1.5.1", id: `${name} 1.5.1` };
    }),
  ];
  const rootDeps = packages.slice(1).map((dep) => {
    return dep.id;
  });
  const nodes = packages.map((pkg, index) => {
    return { id: pkg.id, dependencies: index === 0 ? rootDeps : [] };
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
    versionInputHash: "version-input-sha256-fff",
    stagingOverlayHash: "staging-overlay-sha256-ggg",
    sourceTreeHash: "source-tree-sha256-ddd",
    frontendDistHash: "frontend-dist-sha256-eee",
    serviceEnvHash: "service-env-sha256-hhh",
    ...overrides,
  };
}

/** Writes minimal host `src-tauri` tree fixtures with target/gen noise. */
export async function writeHostStageFixture(hostDir: string): Promise<void> {
  await _writeRelativeFiles({
    rootDir: hostDir,
    files: {
      "icons/icon.icns": "icon",
      "target/debug/skip": "skip",
      "gen/schemas/skip.json": "skip",
    },
  });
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
  const rootPkg = {
    name: "avandar-desktop",
    version: "0.0.0",
    id: "avandar-desktop 0.0.0",
  };
  return [
    JSON.stringify({ version: 1, packages: [rootPkg], resolve: null }),
    JSON.stringify({
      version: 1,
      packages: [rootPkg],
      resolve: {
        nodes: [{ id: rootPkg.id, dependencies: [] }],
        root: rootPkg.id,
      },
    }),
    "avandar-desktop v0.0.0\n",
  ];
}

async function _makeBundleCases(
  options: Readonly<{
    dir: string;
    specs: ReadonlyArray<[RegExp, SyntheticBundleOptions]>;
  }>,
): Promise<Array<{ error: RegExp; bundle: string }>> {
  return Promise.all(
    options.specs.map(async ([error, bundle]) => {
      return {
        error,
        bundle: await createSyntheticBundle(options.dir, bundle),
      };
    }),
  );
}

/** Builds poisoned release bundle fixtures with expected failure patterns. */
export async function createPoisonedBundleCases(
  dir: string,
): Promise<Array<{ error: RegExp; bundle: string }>> {
  return _makeBundleCases({
    dir,
    specs: POISONED_BUNDLE_SPECS,
  });
}

/** Builds incomplete release bundle fixtures missing required evidence. */
export async function createMissingEvidenceCases(
  dir: string,
): Promise<Array<{ error: RegExp; bundle: string }>> {
  return _makeBundleCases({
    dir,
    specs: [
      [/Info\.plist/i, { appName: "NoPlist.app", includeInfoPlist: false }],
      [/executable/i, { appName: "NoBinary.app", includeExecutable: false }],
      [/Resources/i, { appName: "NoResources.app", includeResources: false }],
    ],
  });
}

/** Creates clean external capability and frontend dist fixture directories. */
export async function writeCleanExternalReleaseDirs(
  rootDir: string,
): Promise<{ capsDir: string; distDir: string }> {
  const capsDir = join(rootDir, "capabilities");
  const distDir = join(rootDir, "dist");
  await _writeRelativeFiles({
    rootDir,
    files: {
      "capabilities/main.json": JSON.stringify({
        identifier: "main",
        permissions: ["core:default"],
      }),
      "dist/index.html":
        '<html><script type="module" src="/auth-vendor.js"></script><script>const api = "https://app.standin.invalid/";</script></html>',
      "dist/auth-vendor.js": [
        'const d={url:"http://localhost:9999",storageKey:"supabase.auth.token"};',
        'const g="http://localhost:9999",s="supabase.auth.token";',
        'window.origin!=="null"?this.origin=window.origin:this.origin="http://localhost";',
      ].join(""),
    },
  });
  return { capsDir, distDir };
}

/** Writes tiny Node probe scripts for silent, listening, and crashing runs. */
export async function writeDriverProbeScripts(rootDir: string): Promise<{
  silentScript: string;
  listeningScript: string;
  crashingScript: string;
}> {
  await _writeRelativeFiles({
    rootDir,
    files: {
      "silent.mjs": "setInterval(() => {}, 1000);\n",
      "listening.mjs":
        'import net from "node:net";\nnet.createServer().listen(Number(process.env.TAURI_WEBDRIVER_PORT), "127.0.0.1");\n',
      "crashing.mjs": "process.exit(42);\n",
    },
  });
  return {
    silentScript: join(rootDir, "silent.mjs"),
    listeningScript: join(rootDir, "listening.mjs"),
    crashingScript: join(rootDir, "crashing.mjs"),
  };
}
