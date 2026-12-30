/*
 * Pure staging transforms for isolated desktop driver builds.
 */

import { readFileSync } from "node:fs";
import { relative, resolve } from "node:path";

/** Supported macOS Rust target triples for the desktop driver build. */
export const DRIVER_TARGET_TRIPLES = [
  "aarch64-apple-darwin",
  "x86_64-apple-darwin",
] as const;

/** Supported macOS Rust target triple for the desktop driver build. */
export type DriverTargetTriple = (typeof DRIVER_TARGET_TRIPLES)[number];

/** Supported staged build flavors for the desktop test driver. */
export const DRIVER_BUILD_FLAVORS = ["driver", "driver-crash"] as const;

/** Supported staged build flavor for the desktop test driver. */
export type DriverBuildFlavor = (typeof DRIVER_BUILD_FLAVORS)[number];

/** Returns true when `value` is a supported macOS driver Rust target triple. */
export function isDriverTargetTriple(
  value: string,
): value is DriverTargetTriple {
  return (DRIVER_TARGET_TRIPLES as readonly string[]).includes(value);
}

/** Returns true when `value` is a supported desktop driver build flavor. */
export function isDriverBuildFlavor(value: string): value is DriverBuildFlavor {
  return (DRIVER_BUILD_FLAVORS as readonly string[]).includes(value);
}

/**
 * Validates and returns a typed macOS driver target triple; throws on
 * unsupported targets.
 */
export function parseDriverTargetTriple(target: string): DriverTargetTriple {
  if (!isDriverTargetTriple(target)) {
    throw new Error(
      `Unsupported macOS driver target "${target}". Expected aarch64-apple-darwin or x86_64-apple-darwin`,
    );
  }
  return target;
}

/** Result of transforming the host Tauri config for a staged driver build. */
export type StagedTauriConfigResult = {
  configJson: string;
  beforeBuildCommand: string;
  beforeBuildCwd: string;
  resolvedFrontendDist: string;
  capabilityNames: string[];
};

/** Embedded WebDriver plugin crate added only to the staged Cargo manifest. */
export const DRIVER_CRATE_NAME = "tauri-plugin-wdio-webdriver";

/** Exact crate version pinned in the staged Cargo manifest. */
export const DRIVER_CRATE_VERSION = "=1.5.1";

/** Capability permission appended only to staged test capabilities. */
export const DRIVER_ACL_PERMISSION = "wdio-webdriver:default";

/** Single builder expression replaced in the staged `src/lib.rs` copy. */
export const DRIVER_BUILDER_ANCHOR = "tauri::Builder::default()";

const RUST_TOKEN_PATTERN =
  /\/\/[^\n]*|\/\*[\s\S]*?\*\/|"(?:\\.|[^"\\])*"|tauri::Builder::default\(\)/g;

function _toRecord(
  options: Readonly<{ value: unknown; label: string }>,
): Record<string, unknown> {
  if (
    typeof options.value !== "object" ||
    options.value === null ||
    Array.isArray(options.value)
  ) {
    throw new Error(`${options.label} must be a JSON object`);
  }
  return options.value as Record<string, unknown>;
}

function _toOptionalRecord(value: unknown): Record<string, unknown> {
  return typeof value !== "object" || value === null || Array.isArray(value)
    ? {}
    : (value as Record<string, unknown>);
}

function _buildDriverAnchorSnippet(flavor: DriverBuildFlavor, builderSource: string): string {
  if (flavor === "driver-crash") {
    return [
      "{",
      `    let builder = ${builderSource}`,
      "        .plugin(tauri_plugin_wdio_webdriver::init());",
      "    if std::process::id() != 0 {",
      '        eprintln!("avandar-driver: injected startup crash");',
      "        std::process::exit(42);",
      "    }",
      "    builder",
      "}",
    ].join("\n");
  }
  return [
    "{",
    `    let builder = ${builderSource};`,
    '    if std::env::var_os("TAURI_WEBDRIVER_PORT").is_some() {',
    "        builder.plugin(tauri_plugin_wdio_webdriver::init()).plugin(profile_driver::observer())",
    "    } else {",
    "        builder",
    "    }",
    "}",
  ].join("\n");
}

function _getCapabilityNamesFromConfig(
  appConfig: Readonly<Record<string, unknown>>,
): string[] {
  const security = _toOptionalRecord(appConfig.security);
  const rawCapabilities = security.capabilities;
  if (!Array.isArray(rawCapabilities)) {
    return [];
  }
  return rawCapabilities.filter((entry): entry is string => {
    return typeof entry === "string" && entry.length > 0;
  });
}

/** Rebases a `.json` `version` path for a staged `src-tauri` directory. */
export function getStagedVersionFromHostConfig(
  options: Readonly<{
    version: unknown;
    hostSrcTauriDir: string;
    stagedSrcTauriDir: string;
  }>,
): unknown {
  return typeof options.version === "string" &&
    options.version.endsWith(".json")
    ? relative(
        options.stagedSrcTauriDir,
        resolve(options.hostSrcTauriDir, options.version),
      )
    : options.version;
}

/** Extracts Tauri v2 `build.beforeBuildCommand` and its host working dir. */
export function getBeforeBuildCommandFromConfig(
  options: Readonly<{
    rawCommand: unknown;
    hostSrcTauriDir: string;
  }>,
): { beforeBuildCommand: string; beforeBuildCwd: string } {
  const defaultCwd = resolve(options.hostSrcTauriDir, "..");
  if (options.rawCommand === undefined || options.rawCommand === null) {
    return { beforeBuildCommand: "", beforeBuildCwd: defaultCwd };
  }
  if (typeof options.rawCommand === "string") {
    return {
      beforeBuildCommand: options.rawCommand,
      beforeBuildCwd: defaultCwd,
    };
  }
  const commandRecord = _toRecord({
    value: options.rawCommand,
    label: "tauri.conf.json build.beforeBuildCommand",
  });
  if (typeof commandRecord.script !== "string") {
    throw new Error(
      "tauri.conf.json build.beforeBuildCommand.script must be a string",
    );
  }
  if (
    commandRecord.cwd !== undefined &&
    commandRecord.cwd !== null &&
    typeof commandRecord.cwd !== "string"
  ) {
    throw new Error(
      "tauri.conf.json build.beforeBuildCommand.cwd must be a string",
    );
  }
  const beforeBuildCwd =
    typeof commandRecord.cwd === "string" && commandRecord.cwd.trim().length > 0
      ? resolve(options.hostSrcTauriDir, commandRecord.cwd)
      : defaultCwd;
  return { beforeBuildCommand: commandRecord.script, beforeBuildCwd };
}

function _getPermissionIdentifier(entry: unknown): string | undefined {
  if (typeof entry === "string" && entry.trim().length > 0) {
    return entry;
  }
  if (typeof entry !== "object" || entry === null || Array.isArray(entry)) {
    return undefined;
  }
  const identifier = (entry as Record<string, unknown>).identifier;
  return typeof identifier === "string" && identifier.trim().length > 0
    ? identifier
    : undefined;
}

/** Derives a staged `Cargo.toml` pinning the embedded WebDriver plugin. */
export function patchCargoManifestForDriver(manifestToml: string): string {
  if (manifestToml.includes(DRIVER_CRATE_NAME)) {
    throw new Error(
      `Host Cargo.toml must not already contain ${DRIVER_CRATE_NAME}`,
    );
  }
  const depsHeaderPattern = /^\[dependencies\]\s*$/m;
  const match = depsHeaderPattern.exec(manifestToml);
  if (match === null || match.index === undefined) {
    throw new Error("Host Cargo.toml is missing a [dependencies] section");
  }
  const insertAt = match.index + match[0].length;
  const pinnedLine = `\n${DRIVER_CRATE_NAME} = "${DRIVER_CRATE_VERSION}"`;
  return `${manifestToml.slice(0, insertAt)}${pinnedLine}${manifestToml.slice(insertAt)}`;
}

function _getSingleInstanceEnd(source: string, builderEnd: number): number {
  const tail = source.slice(builderEnd);
  const prefix = /^\s*\.plugin\(tauri_plugin_single_instance::init\(/.exec(tail);
  const registrations = source.match(/tauri_plugin_single_instance::init\(/g);
  if (prefix === null || registrations?.length !== 1) {
    throw new Error("Expected exactly one single-instance registration first in the builder");
  }
  const pluginOpen = tail.indexOf("(");
  const tokens = tail.slice(pluginOpen).matchAll(
    /\/\/[^\n]*|\/\*[\s\S]*?\*\/|"(?:\\.|[^"\\])*"|[()]/g,
  );
  let depth = 0;
  for (const token of tokens) {
    if (token[0] === "(") { depth += 1; }
    if (token[0] === ")") {
      depth -= 1;
      if (depth === 0) { return builderEnd + pluginOpen + (token.index ?? 0) + 1; }
    }
  }
  throw new Error("Unclosed single-instance registration in staged src/lib.rs");
}

/** Injects WebDriver after the host's single-instance registration. */
export function patchLibRsForDriver(
  options: Readonly<{
    libRsSource: string;
    flavor: DriverBuildFlavor;
  }>,
): string {
  const matches = Array.from(
    options.libRsSource.matchAll(RUST_TOKEN_PATTERN),
  ).filter((tokenMatch) => {
    return tokenMatch[0] === DRIVER_BUILDER_ANCHOR;
  });
  if (matches.length === 0) {
    throw new Error(
      `Failed to locate ${DRIVER_BUILDER_ANCHOR} anchor in staged src/lib.rs`,
    );
  }
  if (matches.length > 1) {
    throw new Error(
      `Expected one ${DRIVER_BUILDER_ANCHOR} anchor in staged src/lib.rs, found ${matches.length}`,
    );
  }
  const startIndex = matches[0]?.index;
  if (startIndex === undefined) {
    throw new Error(
      `Unable to compute offset for ${DRIVER_BUILDER_ANCHOR} in staged src/lib.rs`,
    );
  }
  const endIndex = _getSingleInstanceEnd(
    options.libRsSource, startIndex + DRIVER_BUILDER_ANCHOR.length,
  );
  const replacement = _buildDriverAnchorSnippet(
    options.flavor, options.libRsSource.slice(startIndex, endIndex),
  );
  const staged = `${options.libRsSource.slice(0, startIndex)}${replacement}${options.libRsSource.slice(endIndex)}`;
  if (options.flavor === "driver-crash") {
    return staged;
  }
  const launcher = "Arc::new(window::DefaultPartLauncher)";
  if (staged.split(launcher).length !== 2) {
    throw new Error("Expected exactly one desktop part launcher in the staged host");
  }
  // Inline the source so the existing overlay digest covers every fixture byte.
  const fixture = readFileSync(new URL("./fixtures/profile_driver.rs", import.meta.url), "utf8");
  return `${staged.replace(launcher, "Arc::new(profile_driver::launcher(app))")}\n${fixture}`;
}

/** Appends only the embedded WebDriver test ACL entry to a capability. */
export function patchCapabilityForDriver(capabilityJson: string): string {
  const parsed = _toRecord({
    value: JSON.parse(capabilityJson),
    label: "Capability file",
  });
  const permissions = parsed.permissions;
  if (
    !Array.isArray(permissions) ||
    !permissions.every((entry) => {
      return _getPermissionIdentifier(entry) !== undefined;
    })
  ) {
    throw new Error(
      "Capability file must declare string or scoped-object permissions",
    );
  }
  if (
    permissions.some((entry) => {
      return _getPermissionIdentifier(entry) === DRIVER_ACL_PERMISSION;
    })
  ) {
    throw new Error(
      `Host capability must not already grant ${DRIVER_ACL_PERMISSION}`,
    );
  }
  const updated = {
    ...parsed,
    permissions: [...permissions, DRIVER_ACL_PERMISSION],
  };
  return `${JSON.stringify(updated, undefined, 2)}\n`;
}

function _readHostTauriConfig(hostConfigJson: string): {
  parsed: Record<string, unknown>;
  identifier: string;
  hostBuild: Record<string, unknown>;
  frontendDist: string;
} {
  const parsed = _toRecord({
    value: JSON.parse(hostConfigJson),
    label: "tauri.conf.json",
  });
  const identifier = parsed.identifier;
  if (typeof identifier !== "string" || identifier.length === 0) {
    throw new Error("Host tauri.conf.json must define a non-empty identifier");
  }
  const hostBuild = _toRecord({
    value: parsed.build,
    label: "tauri.conf.json build",
  });
  const frontendDist = hostBuild.frontendDist;
  if (typeof frontendDist !== "string" || frontendDist.length === 0) {
    throw new Error(
      "Host tauri.conf.json must define a non-empty build.frontendDist",
    );
  }
  return { parsed, identifier, hostBuild, frontendDist };
}

type PatchTauriConfigOptions = {
  hostConfigJson: string;
  hostSrcTauriDir: string;
  stagedSrcTauriDir: string;
  flavor: DriverBuildFlavor;
};

function _buildStagedTauriConfig(
  options: Readonly<{
    host: ReturnType<typeof _readHostTauriConfig>;
    patch: Readonly<PatchTauriConfigOptions>;
    resolvedFrontendDist: string;
  }>,
): Record<string, unknown> {
  const { parsed, identifier, hostBuild } = options.host;
  const { hostSrcTauriDir, stagedSrcTauriDir, flavor } = options.patch;
  const identifierSuffix = flavor === "driver-crash" ? "test.crash" : "test";
  const stagedBuildEntries = Object.entries(hostBuild).filter(([key]) => {
    return key !== "devUrl";
  });
  return {
    ...parsed,
    version: getStagedVersionFromHostConfig({
      version: parsed.version,
      hostSrcTauriDir,
      stagedSrcTauriDir,
    }),
    identifier: `${identifier}.${identifierSuffix}`,
    build: {
      ...Object.fromEntries(stagedBuildEntries),
      beforeBuildCommand: "",
      frontendDist: relative(stagedSrcTauriDir, options.resolvedFrontendDist),
    },
    bundle: {
      ..._toOptionalRecord(parsed.bundle),
      active: true,
      targets: ["app"],
    },
  };
}

/** Derives staged `tauri.conf.json` for packaged assets with no dev server. */
export function patchTauriConfigForDriver(
  options: Readonly<PatchTauriConfigOptions>,
): StagedTauriConfigResult {
  const host = _readHostTauriConfig(options.hostConfigJson);
  const { beforeBuildCommand, beforeBuildCwd } =
    getBeforeBuildCommandFromConfig({
      rawCommand: host.hostBuild.beforeBuildCommand,
      hostSrcTauriDir: options.hostSrcTauriDir,
    });
  const resolvedFrontendDist = resolve(
    options.hostSrcTauriDir,
    host.frontendDist,
  );
  const stagedConfig = _buildStagedTauriConfig({
    host,
    patch: options,
    resolvedFrontendDist,
  });
  return {
    configJson: `${JSON.stringify(stagedConfig, undefined, 2)}\n`,
    beforeBuildCommand,
    beforeBuildCwd,
    resolvedFrontendDist,
    capabilityNames: _getCapabilityNamesFromConfig(
      _toOptionalRecord(host.parsed.app),
    ),
  };
}
