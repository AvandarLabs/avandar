/*
 * Hardening fixture builders for release guard and driver staging edge-case
 * tests: plist spoofing, symlinks, auxiliary binaries, optional Cargo deps,
 * and escaped cache metadata.
 */

import { mkdir, symlink, writeFile } from "node:fs/promises";
import { join } from "node:path";
import {
  createSyntheticBundle,
  makeCacheInputs,
} from "./releaseGuard.fixtures";
import type { DriverCacheInputs } from "../buildDriver";
import type { VerifyReleaseOptions } from "../releaseGuard";

/** Builds clean metadata with transitive `keyboard-types` webdriver feature. */
export function makeCargoMetadataWithKeyboardTypesJson(): string {
  return JSON.stringify({
    version: 1,
    workspace_members: ["avandar-desktop 0.0.0"],
    packages: [
      {
        name: "avandar-desktop",
        version: "0.0.0",
        id: "avandar-desktop 0.0.0",
        dependencies: [{ name: "tauri" }],
        features: {},
      },
      {
        name: "tauri",
        version: "2.11.5",
        id: "tauri 2.11.5",
        dependencies: [{ name: "keyboard-types" }],
      },
      {
        name: "keyboard-types",
        version: "0.7.0",
        id: "keyboard-types 0.7.0",
        dependencies: [{ name: "unicode-segmentation" }],
        features: {
          default: ["serde", "webdriver"],
          webdriver: ["unicode-segmentation"],
        },
      },
    ],
    resolve: {
      nodes: [
        { id: "avandar-desktop 0.0.0", dependencies: ["tauri 2.11.5"] },
        { id: "tauri 2.11.5", dependencies: ["keyboard-types 0.7.0"] },
        { id: "keyboard-types 0.7.0", dependencies: [] },
      ],
      root: "avandar-desktop 0.0.0",
    },
  });
}

/** Builds `cargo metadata` JSON with an optional driver dep and feature. */
export function makeOptionalDriverCargoMetadataJson(): string {
  return JSON.stringify({
    version: 1,
    packages: [
      {
        name: "avandar-desktop",
        version: "0.0.0",
        id: "avandar-desktop 0.0.0",
        dependencies: [
          {
            name: "tauri-plugin-wdio-webdriver",
            rename: "helper_crate",
            optional: true,
          },
        ],
        features: {
          webdriver: ["dep:tauri-plugin-wdio-webdriver"],
        },
      },
      { name: "tauri", version: "2.11.5", id: "tauri 2.11.5" },
    ],
    resolve: {
      nodes: [
        { id: "avandar-desktop 0.0.0", dependencies: ["tauri 2.11.5"] },
        { id: "tauri 2.11.5", dependencies: [] },
      ],
      root: "avandar-desktop 0.0.0",
    },
  });
}

async function _createSpoofedPlistBundles(dir: string): Promise<{
  traversalApp: string;
  commentedIdApp: string;
  duplicateIdApp: string;
}> {
  const traversalApp = await createSyntheticBundle(dir, {
    appName: "TraversalExec.app",
    executableName: "../Resources/icon.icns",
    includeExecutable: false,
  });
  const commentedIdApp = await createSyntheticBundle(dir, {
    appName: "CommentedId.app",
    extraFiles: {
      "Contents/Info.plist": [
        '<?xml version="1.0" encoding="UTF-8"?>',
        '<plist version="1.0"><dict>',
        "  <!-- <key>CFBundleIdentifier</key><string>com.avandarlabs.desktop</string> -->",
        "  <key>CFBundleIdentifier</key><string>com.avandarlabs.desktop.test</string>",
        "  <key>CFBundleExecutable</key><string>avandar-desktop</string>",
        "</dict></plist>",
      ].join("\n"),
    },
  });
  const duplicateIdApp = await createSyntheticBundle(dir, {
    appName: "DuplicateId.app",
    extraFiles: {
      "Contents/Info.plist": [
        '<?xml version="1.0" encoding="UTF-8"?>',
        '<plist version="1.0"><dict>',
        "  <key>CFBundleIdentifier</key><string>com.avandarlabs.desktop</string>",
        "  <key>CFBundleIdentifier</key><string>com.avandarlabs.desktop.test</string>",
        "  <key>CFBundleExecutable</key><string>avandar-desktop</string>",
        "</dict></plist>",
      ].join("\n"),
    },
  });
  return { traversalApp, commentedIdApp, duplicateIdApp };
}

async function _createSymlinkedExternalDirs(
  dir: string,
): Promise<{ symlinkedCapsDir: string; symlinkedDistDir: string }> {
  const outsideDir = join(dir, "outside-targets");
  const symlinkedCapsDir = join(dir, "symlinked-caps");
  const symlinkedDistDir = join(dir, "symlinked-dist");
  await Promise.all([
    mkdir(outsideDir, { recursive: true }),
    mkdir(symlinkedCapsDir, { recursive: true }),
    mkdir(symlinkedDistDir, { recursive: true }),
  ]);
  await Promise.all([
    writeFile(
      join(outsideDir, "evil-cap.json"),
      JSON.stringify({
        identifier: "main",
        permissions: ["core:default", "wdio-webdriver:default"],
      }),
    ),
    writeFile(
      join(outsideDir, "evil-dist.js"),
      'export const dev = "http://127.0.0.1:5173";',
    ),
    writeFile(join(symlinkedDistDir, "index.html"), "<html></html>"),
  ]);
  await Promise.all([
    symlink(
      join(outsideDir, "evil-cap.json"),
      join(symlinkedCapsDir, "main.json"),
    ),
    symlink(
      join(outsideDir, "evil-dist.js"),
      join(symlinkedDistDir, "linked.js"),
    ),
  ]);
  return { symlinkedCapsDir, symlinkedDistDir };
}

/** One synthetic bundle that `verifyRelease` must reject. */
export type ReleaseRejectionCase = {
  bundle: string;
  verifyOptions?: VerifyReleaseOptions;
  error: RegExp;
};

async function _createTamperedContentBundles(dir: string): Promise<{
  helperWdioApp: string;
  brokenLinkApp: string;
}> {
  const helperWdioApp = await createSyntheticBundle(dir, {
    appName: "HelperWdio.app",
    extraFiles: {
      "Contents/Helpers/avandar-helper": Buffer.from(
        "\xcf\xfa\xed\xfe\0[WDIO-Rust]\0__wdio_original_core__\0",
        "latin1",
      ),
    },
  });
  const brokenLinkApp = await createSyntheticBundle(dir, {
    appName: "BrokenLink.app",
  });
  await symlink(
    join(dir, "nonexistent-target.json"),
    join(brokenLinkApp, "Contents/Resources/dangling.json"),
  );
  return { helperWdioApp, brokenLinkApp };
}

/** Builds spoofed plist, auxiliary binary, and symlink test failure cases. */
export async function createHardeningRejectionCases(
  options: Readonly<{ dir: string; cleanApp: string }>,
): Promise<{ traversalApp: string; cases: ReleaseRejectionCase[] }> {
  const { traversalApp, commentedIdApp, duplicateIdApp } =
    await _createSpoofedPlistBundles(options.dir);
  const { helperWdioApp, brokenLinkApp } = await _createTamperedContentBundles(
    options.dir,
  );
  const { symlinkedCapsDir, symlinkedDistDir } =
    await _createSymlinkedExternalDirs(options.dir);
  return {
    traversalApp,
    cases: [
      { bundle: traversalApp, error: /CFBundleExecutable/i },
      { bundle: commentedIdApp, error: /identifier/i },
      { bundle: duplicateIdApp, error: /duplicate/i },
      { bundle: helperWdioApp, error: /driver/i },
      { bundle: brokenLinkApp, error: /broken symlink/i },
      {
        bundle: options.cleanApp,
        verifyOptions: { capabilitiesDir: symlinkedCapsDir },
        error: /driver/i,
      },
      {
        bundle: options.cleanApp,
        verifyOptions: { frontendDistDir: symlinkedDistDir },
        error: /development address/i,
      },
    ],
  };
}

/** A file of a desktop build with a password form or a password operation. */
export const PASSWORD_SIGN_IN_CASES: ReadonlyArray<{
  problem: string;
  files: Readonly<Record<string, string>>;
}> = [
  {
    problem: "a password field",
    files: {
      "Contents/Resources/assets/app.js":
        'e.jsx("input",{name:"password",type:"password"})',
    },
  },
  {
    problem: "a password field in HTML",
    files: {
      "Contents/Resources/assets/form.html": '<input type="password">',
    },
  },
  {
    problem: "a password field that can show its text",
    files: {
      "Contents/Resources/assets/app.js":
        'e.jsx("input",{type:r?"text":"password"})',
    },
  },
  {
    problem: "a password field of the component library",
    files: {
      "Contents/Resources/assets/app.js": 'n.displayName="@x/PasswordInput";',
    },
  },
  {
    problem: "a password sign-in of the window",
    files: {
      "Contents/Resources/assets/app.js":
        "await c.auth.signInWithPassword({email:e,password:p});",
    },
  },
  {
    problem: "a password command that the window may call",
    files: {
      "Contents/Resources/capabilities/main.json": JSON.stringify({
        identifier: "main",
        permissions: ["core:default", "session-check-password"],
      }),
    },
  },
  {
    problem: "a password sign-in of the host",
    files: {
      "Contents/MacOS/avandar-desktop":
        "\xcf\xfa\xed\xfe/auth/v1/token?grant_type=password\0",
    },
  },
];

/** Text of a real desktop build that has no password form. */
export const PASSWORD_TEXT_WITHOUT_FORM: Readonly<Record<string, string>> = {
  "Contents/Resources/assets/client.js":
    'const t={number:!0,password:!0,text:!0};if(l.type==="url"||l.type==="password")u();',
  "Contents/Resources/assets/messages.js":
    '{"a":["Reset password"],"b":["Avandar could not use your computer\'s password storage"]}',
};

/** Ambient process env containing Vite and Tauri vars that must be stripped. */
export const AMBIENT_ENV_WITH_DRIVER_KEYS: Readonly<Record<string, string>> = {
  PATH: "/usr/bin",
  VITE_SUPABASE_API_URL: "https://prod.example.com",
  AVANDAR_DESKTOP_OAUTH_CLIENT_ID: "11111111-1111-4111-8111-111111111111",
  TAURI_CONFIG: '{"build":{"devUrl":"http://evil"}}',
  TAURI_WEBDRIVER_PORT: "4445",
  WDIO_EMBEDDED_SERVER: "true",
};

/** Writes a host `tauri.conf.json` missing `build.frontendDist`. */
export async function writeConfigWithoutFrontendDist(
  dir: string,
): Promise<string> {
  const hostDir = join(dir, "no-frontend");
  await mkdir(hostDir, { recursive: true });
  await writeFile(
    join(hostDir, "tauri.conf.json"),
    JSON.stringify({ identifier: "com.avandarlabs.desktop", build: {} }),
  );
  return hostDir;
}

/** Returns cache-input variants that must each yield a unique cache key. */
export function makeMutatedCacheInputVariants(): DriverCacheInputs[] {
  return [
    makeCacheInputs({ flavor: "driver-crash" }),
    makeCacheInputs({ toolchainVersion: "rustc 1.96.0" }),
    makeCacheInputs({ cargoLockHash: "changed" }),
    makeCacheInputs({ pnpmLockHash: "changed" }),
    makeCacheInputs({ tauriConfigHash: "changed" }),
    makeCacheInputs({ versionInputHash: "changed" }),
    makeCacheInputs({ stagingOverlayHash: "changed" }),
    makeCacheInputs({ sourceTreeHash: "changed" }),
    makeCacheInputs({ frontendDistHash: "changed" }),
    makeCacheInputs({ serviceEnvHash: "changed" }),
  ];
}

/** Creates a cache metadata file whose binary points outside `targetDir`. */
export async function writeEscapedCacheMetadata(dir: string): Promise<{
  cacheMetaPath: string;
  cargoTargetDir: string;
  expectedKey: string;
}> {
  const cargoTargetDir = join(dir, "cargo-target");
  const outsideExecutable = join(dir, "outside-binary");
  const cacheMetaPath = join(dir, "cache-meta.json");
  const expectedKey = "aarch64-apple-darwin-driver-abc123";
  await mkdir(cargoTargetDir, { recursive: true });
  await Promise.all([
    writeFile(outsideExecutable, "binary"),
    writeFile(
      cacheMetaPath,
      JSON.stringify({
        cacheKey: expectedKey,
        executablePath: outsideExecutable,
        target: "aarch64-apple-darwin",
        flavor: "driver",
      }),
    ),
  ]);
  return { cacheMetaPath, cargoTargetDir, expectedKey };
}
