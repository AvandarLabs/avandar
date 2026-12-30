/*
 * Synthetic Cargo build-output, full-bundle executable, empty-evidence, and
 * malformed-graph fixtures for release guard evidence tests.
 */

import { chmod, mkdir, rm, symlink, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { brotliCompressSync } from "node:zlib";
import {
  createIconOnlyBundle,
  createSyntheticBundle,
  writeCleanExternalReleaseDirs,
} from "./releaseGuard.fixtures";

/** Overrides for an extra sibling Cargo `out/` directory in the same tree. */
export type SiblingCargoOutSpec = {
  dirName: string;
  capabilitiesJson?: string;
  includeCapabilitiesJson?: boolean;
  aclManifestsJson?: string;
  stalePoisonedJs?: string;
};

/** Options for constructing a synthetic Cargo target tree with `out/` files. */
export type CargoBuildTreeOptions = {
  htmlContent?: string;
  scriptPathKey?: string;
  scriptContent?: string;
  includeScriptKeyInBinary?: boolean;
  stalePoisonedJs?: string;
  capabilitiesJson?: string;
  includeCapabilitiesJson?: boolean;
  aclManifestsJson?: string;
  extraSiblingOutDirs?: readonly SiblingCargoOutSpec[];
};

type CompressedCargoAssets = {
  htmlCompressed: Buffer;
  scriptCompressed: Buffer;
  binaryPayload: Buffer;
};

const DEFAULT_CARGO_CAPABILITIES_JSON = JSON.stringify({
  main: {
    identifier: "main",
    windows: ["main"],
    permissions: ["core:default"],
  },
});

const TWO_NODE_PACKAGES = [
  { name: "avandar-desktop", version: "0.0.0", id: "avandar-desktop 0.0.0" },
  { name: "tauri", version: "2.11.5", id: "tauri 2.11.5" },
];

function _buildCompressedCargoAssets(
  options: Readonly<CargoBuildTreeOptions>,
): CompressedCargoAssets {
  const scriptPathKey = options.scriptPathKey ?? "/assets/index-fixture.js";
  const htmlContent =
    options.htmlContent ??
    `<!doctype html><html><head><script type="module" src="${scriptPathKey}"></script></head><body></body></html>`;
  const scriptContent =
    options.scriptContent ??
    'export const endpoint = "https://app.standin.invalid/";\n';
  const htmlCompressed = brotliCompressSync(Buffer.from(htmlContent, "utf8"));
  const scriptCompressed = brotliCompressSync(
    Buffer.from(scriptContent, "utf8"),
  );
  const binaryPayload = Buffer.concat([
    Buffer.from("\xcf\xfa\xed\xfe\0clean-cargo-release\0", "latin1"),
    htmlCompressed,
    Buffer.from("\0", "latin1"),
    scriptCompressed,
    Buffer.from("\0", "latin1"),
    ...(options.includeScriptKeyInBinary !== false
      ? [Buffer.from(`${scriptPathKey}\0`, "utf8")]
      : []),
  ]);
  return { htmlCompressed, scriptCompressed, binaryPayload };
}

async function _writeCargoOutEvidenceFiles(
  options: Readonly<{
    outDir: string;
    assetsDir: string;
    assets: Readonly<CompressedCargoAssets>;
    treeOptions: Readonly<CargoBuildTreeOptions>;
  }>,
): Promise<void> {
  const { outDir, assetsDir, assets, treeOptions } = options;
  const writes: Array<Promise<void>> = [
    writeFile(join(assetsDir, "embedded-index.html"), assets.htmlCompressed),
    writeFile(join(assetsDir, "embedded-app.js"), assets.scriptCompressed),
  ];
  if (treeOptions.stalePoisonedJs !== undefined) {
    writes.push(
      writeFile(
        join(assetsDir, "stale-old-driver.js"),
        brotliCompressSync(Buffer.from(treeOptions.stalePoisonedJs, "utf8")),
      ),
    );
  }
  if (treeOptions.includeCapabilitiesJson !== false) {
    writes.push(
      writeFile(
        join(outDir, "capabilities.json"),
        treeOptions.capabilitiesJson ?? DEFAULT_CARGO_CAPABILITIES_JSON,
        "utf8",
      ),
    );
  }
  if (treeOptions.aclManifestsJson !== undefined) {
    writes.push(
      writeFile(
        join(outDir, "acl-manifests.json"),
        treeOptions.aclManifestsJson,
        "utf8",
      ),
    );
  }
  await Promise.all(writes);
}

/**
 * Creates a synthetic Cargo `release/bundle/macos/Avandar.app` alongside its
 * sibling `release/build/avandar-desktop-fixture/out/` tree with real Brotli
 * assets embedded verbatim into the bundle's primary Mach-O executable.
 */
export async function createSyntheticCargoBuildTree(
  rootDir: string,
  options: Readonly<CargoBuildTreeOptions> = {},
): Promise<{ bundlePath: string; outDir: string; assetsDir: string }> {
  const releaseDir = join(rootDir, "release");
  const macosBundleDir = join(releaseDir, "bundle/macos");
  const outDir = join(releaseDir, "build/avandar-desktop-fixture/out");
  const assetsDir = join(outDir, "tauri-codegen-assets");
  await Promise.all([
    mkdir(macosBundleDir, { recursive: true }),
    mkdir(assetsDir, { recursive: true }),
  ]);
  const assets = _buildCompressedCargoAssets(options);
  const bundlePath = await createSyntheticBundle(macosBundleDir, {
    appName: "Avandar.app",
    includeSelfContainedEvidence: false,
    binaryPayload: assets.binaryPayload,
  });
  await _writeCargoOutEvidenceFiles({
    outDir,
    assetsDir,
    assets,
    treeOptions: options,
  });
  await Promise.all(
    (options.extraSiblingOutDirs ?? []).map(async (extra) => {
      const siblingOutDir = join(releaseDir, "build", extra.dirName, "out");
      const siblingAssetsDir = join(siblingOutDir, "tauri-codegen-assets");
      await mkdir(siblingAssetsDir, { recursive: true });
      await _writeCargoOutEvidenceFiles({
        outDir: siblingOutDir,
        assetsDir: siblingAssetsDir,
        assets,
        treeOptions: extra,
      });
    }),
  );
  return { bundlePath, outDir, assetsDir };
}

/**
 * Writes a non-executable (`0o644`) stripped Mach-O binary into `relativePath`
 * inside a clean synthetic bundle to verify magic-byte full-bundle scanning.
 */
export async function createHiddenMachOBundle(
  options: Readonly<{
    rootDir: string;
    appName: string;
    relativePath: string;
    payload: Buffer;
  }>,
): Promise<string> {
  const bundlePath = await createSyntheticBundle(options.rootDir, {
    appName: options.appName,
    extraFiles: { [options.relativePath]: options.payload },
  });
  await chmod(join(bundlePath, options.relativePath), 0o644);
  return bundlePath;
}

function _makeTwoNodeCargoGraph(
  options: Readonly<{
    rootDeps: readonly string[];
    root: string | null;
    workspaceMembers?: readonly string[];
  }>,
): string {
  return JSON.stringify({
    version: 1,
    ...(options.workspaceMembers !== undefined
      ? { workspace_members: options.workspaceMembers }
      : {}),
    packages: TWO_NODE_PACKAGES,
    resolve: {
      nodes: [
        { id: "avandar-desktop 0.0.0", dependencies: [...options.rootDeps] },
        { id: "tauri 2.11.5", dependencies: [] },
      ],
      root: options.root,
    },
  });
}

/** Builds malformed Cargo metadata graphs that must fail closed. */
export function makeInvalidCargoGraphCases(): Array<{
  name: string;
  graphJson: string;
}> {
  return [
    {
      name: "disconnected nodes",
      graphJson: _makeTwoNodeCargoGraph({
        workspaceMembers: ["avandar-desktop 0.0.0"],
        rootDeps: [],
        root: "avandar-desktop 0.0.0",
      }),
    },
    {
      name: "missing root and workspace members",
      graphJson: _makeTwoNodeCargoGraph({
        rootDeps: ["tauri 2.11.5"],
        root: null,
      }),
    },
    {
      name: "unknown dependency target",
      graphJson: _makeTwoNodeCargoGraph({
        rootDeps: ["tauri 2.11.5", "ghost 0.1.0"],
        root: "avandar-desktop 0.0.0",
      }),
    },
  ];
}

type SymlinkTargetKind = "script" | "assets-dir" | "html" | "in-tree-alias";

type SymlinkCaseEntry = {
  bundle: string;
  verifyOptions?: { capabilitiesDir: string; frontendDistDir: string };
  error?: RegExp;
};

const CLEAN_JS_SOURCE =
  'export const apiUrl = "https://app.standin.invalid/";\n';
const CLEAN_ACL_JSON = JSON.stringify({
  identifier: "main",
  permissions: ["core:default"],
});
const SYMLINK_CASE_SPECS: ReadonlyArray<{
  kind: SymlinkTargetKind;
  error?: RegExp;
}> = [
  { kind: "script", error: /escaping local script reference/i },
  { kind: "assets-dir", error: /escaping local script reference/i },
  { kind: "html", error: /escaping/i },
  { kind: "in-tree-alias" },
];

async function _populateSymlinkFrontendRoot(
  options: Readonly<{
    rootDir: string;
    outsideDir: string;
    kind: SymlinkTargetKind;
  }>,
): Promise<void> {
  const { rootDir, outsideDir, kind } = options;
  const htmlPath = join(rootDir, "index.html");
  const assetsDir = join(rootDir, "assets");
  if (kind === "html") {
    await mkdir(assetsDir, { recursive: true });
    await writeFile(join(assetsDir, "app.js"), CLEAN_JS_SOURCE, "utf8");
    await rm(htmlPath, { force: true });
    await symlink(join(outsideDir, "outside-index.html"), htmlPath);
    return;
  }
  const src = kind === "in-tree-alias" ? "/assets/alias.js" : "/assets/app.js";
  await writeFile(
    htmlPath,
    `<html><script type="module" src="${src}"></script></html>`,
    "utf8",
  );
  if (kind === "assets-dir") {
    await symlink(join(outsideDir, "outside-assets"), assetsDir);
    return;
  }
  await mkdir(assetsDir, { recursive: true });
  const scriptPath = join(assetsDir, "app.js");
  if (kind === "script") {
    await symlink(join(outsideDir, "outside-app.js"), scriptPath);
    return;
  }
  await writeFile(scriptPath, CLEAN_JS_SOURCE, "utf8");
  await symlink(scriptPath, join(assetsDir, "alias.js"));
}

async function _buildSymlinkPair(
  options: Readonly<{
    rootDir: string;
    outsideDir: string;
    iconOnly: string;
    spec: Readonly<{ kind: SymlinkTargetKind; error?: RegExp }>;
  }>,
): Promise<SymlinkCaseEntry[]> {
  const { rootDir, outsideDir, iconOnly, spec } = options;
  const bundle = await createSyntheticBundle(rootDir, {
    appName: `Sym-${spec.kind}.app`,
    includeSelfContainedEvidence: false,
    extraFiles: { "Contents/Resources/capabilities/main.json": CLEAN_ACL_JSON },
  });
  const ext = await writeCleanExternalReleaseDirs(
    join(rootDir, `ext-${spec.kind}`),
  );
  await Promise.all([
    _populateSymlinkFrontendRoot({
      rootDir: join(bundle, "Contents/Resources"),
      outsideDir,
      kind: spec.kind,
    }),
    _populateSymlinkFrontendRoot({
      rootDir: ext.distDir,
      outsideDir,
      kind: spec.kind,
    }),
  ]);
  return [
    { bundle, error: spec.error },
    {
      bundle: iconOnly,
      verifyOptions: {
        capabilitiesDir: ext.capsDir,
        frontendDistDir: ext.distDir,
      },
      error: spec.error,
    },
  ];
}

/**
 * Builds self-contained bundle and external `frontendDistDir` fixtures covering
 * escaping script, directory, and HTML symlinks plus an in-tree script alias.
 */
export async function createSymlinkConfinementFixtures(
  rootDir: string,
): Promise<SymlinkCaseEntry[]> {
  const outsideDir = join(rootDir, "outside");
  const outsideAssetsDir = join(outsideDir, "outside-assets");
  await mkdir(outsideAssetsDir, { recursive: true });
  await Promise.all([
    writeFile(join(outsideDir, "outside-app.js"), CLEAN_JS_SOURCE, "utf8"),
    writeFile(join(outsideAssetsDir, "app.js"), CLEAN_JS_SOURCE, "utf8"),
    writeFile(
      join(outsideDir, "outside-index.html"),
      '<html><script type="module" src="/assets/app.js"></script></html>',
      "utf8",
    ),
  ]);
  const iconOnly = await createIconOnlyBundle(rootDir, "SymlinkIconOnly.app");
  const groups = await Promise.all(
    SYMLINK_CASE_SPECS.map((spec) => {
      return _buildSymlinkPair({ rootDir, outsideDir, iconOnly, spec });
    }),
  );
  return groups.flat();
}
