/*
 * Bundle filesystem, Info.plist, stripped-binary, capability, and frontend
 * asset auditors used by `releaseGuard`.
 */

import { access, readdir, readFile, stat } from "node:fs/promises";
import { extname, join, relative } from "node:path";
import {
  inspectTextForForbiddenPatterns,
  TEST_IDENTIFIER_PATTERN,
} from "./releaseGraphHelpers";

/** Parsed bundle metadata extracted from a macOS `.app/Contents/Info.plist`. */
export type ParsedPlistMetadata = {
  bundleIdentifier: string;
  executableName: string;
};

const FORBIDDEN_BINARY_DRIVER_MARKERS: readonly string[] = [
  "tauri-plugin-wdio-webdriver",
  "tauri_plugin_wdio_webdriver",
  "tauri-plugin-wdio",
  "tauri_plugin_wdio",
  "wdio-webdriver:default",
  "wdio-webdriver",
  "wdio:default",
  "wdio:allow-",
  "/wdio/eval",
  "TAURI_WEBDRIVER_PORT",
  "WDIO_EMBEDDED_SERVER",
  "WDIO WebDriver plugin",
  "window.wdioTauri",
  "__wdio_mocks__",
  "__wdio_element_events",
  "__WDIO__",
  "avandar-driver:",
];

const FORBIDDEN_BINARY_DEV_ADDRESS_MARKERS: readonly string[] = [
  "http://127.0.0.1:",
  "https://127.0.0.1:",
  "ws://127.0.0.1:",
  "wss://127.0.0.1:",
  "http://localhost:",
  "https://localhost:",
  "ws://localhost:",
  "wss://localhost:",
  "http://0.0.0.0:",
  "https://0.0.0.0:",
  "http://[::1]:",
  "https://[::1]:",
];

const BUNDLED_SCRIPT_EXTENSIONS = new Set([".js", ".mjs", ".cjs"]);

const INSPECTABLE_TEXT_EXTENSIONS = new Set([
  ".json",
  ".toml",
  ".js",
  ".mjs",
  ".cjs",
  ".html",
  ".htm",
  ".plist",
  ".xml",
  ".yaml",
  ".yml",
]);

function _extractPlistStringValue(
  options: Readonly<{ plistXml: string; key: string }>,
): string | undefined {
  const pattern = new RegExp(
    `<key>${options.key}</key>\\s*<string>([^<]+)</string>`,
  );
  const match = pattern.exec(options.plistXml);
  const rawValue = match?.[1]?.trim();
  return rawValue !== undefined && rawValue.length > 0 ? rawValue : undefined;
}

async function _collectAllFiles(dirPath: string): Promise<string[]> {
  const entries = await readdir(dirPath, { withFileTypes: true });
  const nested = await Promise.all(
    entries.map(async (entry) => {
      const fullPath = join(dirPath, entry.name);
      if (entry.isDirectory()) {
        return _collectAllFiles(fullPath);
      }
      if (entry.isFile()) {
        return [fullPath];
      }
      return [];
    }),
  );
  return nested.flat();
}

async function _collectMacOsExecutableEntries(
  dirPath: string,
): Promise<string[]> {
  const entries = await readdir(dirPath, { withFileTypes: true });
  const nested = await Promise.all(
    entries.map(async (entry) => {
      const fullPath = join(dirPath, entry.name);
      if (entry.isDirectory()) {
        return _collectMacOsExecutableEntries(fullPath);
      }
      if (entry.isFile() || entry.isSymbolicLink()) {
        return [fullPath];
      }
      return [];
    }),
  );
  return nested.flat();
}

async function _inspectMacOsExecutables(
  options: Readonly<{
    bundlePath: string;
    executableName: string;
    bundleIdentifier: string;
  }>,
): Promise<string[]> {
  const macOsDir = join(options.bundlePath, "Contents/MacOS");
  const primaryExecutable = join(macOsDir, options.executableName);
  const violations: string[] = [];

  try {
    const primaryStats = await stat(primaryExecutable);
    if (!primaryStats.isFile() || primaryStats.size === 0) {
      violations.push(
        `missing or empty primary executable: ${primaryExecutable}`,
      );
    }
  } catch {
    violations.push(`missing primary executable: ${primaryExecutable}`);
  }

  let macOsFiles: string[] = [];
  try {
    macOsFiles = await _collectMacOsExecutableEntries(macOsDir);
  } catch {
    violations.push(`missing Contents/MacOS directory in ${options.bundlePath}`);
  }
  const binariesToScan =
    violations.length === 0
      ? [...new Set([primaryExecutable, ...macOsFiles])]
      : macOsFiles;
  const binaryFindings = await Promise.all(
    binariesToScan.map((filePath) => {
      return inspectBinaryForMarkers({
        binaryPath: filePath,
        bundleIdentifier: options.bundleIdentifier,
      });
    }),
  );
  return [...violations, ...binaryFindings.flat()];
}

async function _inspectBundleResources(bundlePath: string): Promise<string[]> {
  const resourcesDir = join(bundlePath, "Contents/Resources");
  let resourceFiles: string[] = [];
  try {
    const resStats = await stat(resourcesDir);
    if (!resStats.isDirectory()) {
      return [`missing Contents/Resources directory in ${bundlePath}`];
    }
    resourceFiles = await _collectAllFiles(resourcesDir);
    if (resourceFiles.length === 0) {
      return [`empty Contents/Resources directory in ${bundlePath}`];
    }
  } catch {
    return [`missing Contents/Resources directory in ${bundlePath}`];
  }
  const textFindings = await Promise.all(
    resourceFiles
      .filter((filePath) => {
        return INSPECTABLE_TEXT_EXTENSIONS.has(extname(filePath).toLowerCase());
      })
      .map(async (filePath) => {
        const content = await readFile(filePath, "utf8");
        const relLabel = relative(bundlePath, filePath);
        const isAclFile =
          relLabel.includes("capabilities") || relLabel.includes("permissions");
        const isBundledScriptFile =
          !isAclFile &&
          BUNDLED_SCRIPT_EXTENSIONS.has(extname(filePath).toLowerCase());
        return inspectTextForForbiddenPatterns({
          label: relLabel,
          content,
          isAclFile,
          isBundledScriptFile,
        });
      }),
  );
  return textFindings.flat();
}

async function _inspectCapabilitiesDir(
  capabilitiesDir: string,
): Promise<string[]> {
  try {
    const capFiles = await _collectAllFiles(capabilitiesDir);
    if (capFiles.length === 0) {
      return [`missing capability files in ${capabilitiesDir}`];
    }
    const findings = await Promise.all(
      capFiles.map(async (filePath) => {
        const content = await readFile(filePath, "utf8");
        return inspectTextForForbiddenPatterns({
          label: relative(capabilitiesDir, filePath),
          content,
          isAclFile: true,
        });
      }),
    );
    return findings.flat();
  } catch {
    return [`missing capabilities directory: ${capabilitiesDir}`];
  }
}

async function _inspectFrontendDistDir(
  frontendDistDir: string,
): Promise<string[]> {
  try {
    await access(join(frontendDistDir, "index.html"));
    const distFiles = await _collectAllFiles(frontendDistDir);
    const findings = await Promise.all(
      distFiles
        .filter((filePath) => {
          return INSPECTABLE_TEXT_EXTENSIONS.has(
            extname(filePath).toLowerCase(),
          );
        })
        .map(async (filePath) => {
          const content = await readFile(filePath, "utf8");
          return inspectTextForForbiddenPatterns({
            label: relative(frontendDistDir, filePath),
            content,
            isAclFile: false,
            isBundledScriptFile: BUNDLED_SCRIPT_EXTENSIONS.has(
              extname(filePath).toLowerCase(),
            ),
          });
        }),
    );
    return findings.flat();
  } catch {
    return [`missing built frontend index.html in ${frontendDistDir}`];
  }
}

function _validatePlistFields(
  plistXml: string,
): { metadata: ParsedPlistMetadata | undefined; violations: string[] } {
  const bundleIdentifier = _extractPlistStringValue({
    plistXml,
    key: "CFBundleIdentifier",
  });
  const executableName = _extractPlistStringValue({
    plistXml,
    key: "CFBundleExecutable",
  });
  const violations: string[] = [];
  if (bundleIdentifier === undefined) {
    violations.push("missing CFBundleIdentifier in Info.plist");
  } else if (TEST_IDENTIFIER_PATTERN.test(bundleIdentifier)) {
    violations.push(
      `forbidden test identifier in Info.plist: ${bundleIdentifier}`,
    );
  }
  if (executableName === undefined) {
    violations.push("missing CFBundleExecutable in Info.plist");
  }
  violations.push(
    ...inspectTextForForbiddenPatterns({
      label: "Contents/Info.plist",
      content: plistXml,
      isAclFile: false,
    }),
  );
  const metadata =
    bundleIdentifier !== undefined && executableName !== undefined
      ? { bundleIdentifier, executableName }
      : undefined;
  return { metadata, violations };
}

/** Parses `Info.plist`, checking required keys and rejecting test IDs. */
export async function parseAndInspectInfoPlist(
  plistPath: string,
): Promise<{
  metadata: ParsedPlistMetadata | undefined;
  violations: string[];
}> {
  let plistXml: string;
  try {
    plistXml = await readFile(plistPath, "utf8");
  } catch {
    return {
      metadata: undefined,
      violations: [`missing Info.plist at ${plistPath}`],
    };
  }
  if (plistXml.trim().length === 0) {
    return {
      metadata: undefined,
      violations: [`empty Info.plist at ${plistPath}`],
    };
  }
  return _validatePlistFields(plistXml);
}

/** Scans an executable binary buffer for driver markers even if stripped. */
export async function inspectBinaryForMarkers(
  options: Readonly<{
    binaryPath: string;
    bundleIdentifier?: string;
  }>,
): Promise<string[]> {
  let bytes: Buffer;
  try {
    const fileStats = await stat(options.binaryPath);
    if (!fileStats.isFile() || fileStats.size === 0) {
      return [`missing or empty executable binary: ${options.binaryPath}`];
    }
    bytes = await readFile(options.binaryPath);
  } catch {
    return [`missing executable binary: ${options.binaryPath}`];
  }
  const driverViolations = FORBIDDEN_BINARY_DRIVER_MARKERS.filter((marker) => {
    return bytes.indexOf(marker) !== -1;
  }).map((marker) => {
    return `forbidden test driver marker "${marker}" in executable ${options.binaryPath}`;
  });
  const devViolations = FORBIDDEN_BINARY_DEV_ADDRESS_MARKERS.filter(
    (marker) => {
      return bytes.indexOf(marker) !== -1;
    },
  ).map((marker) => {
    return `forbidden development address "${marker}" in executable ${options.binaryPath}`;
  });
  const testIdMarkers = [
    "com.avandarlabs.desktop.test",
    ...(options.bundleIdentifier !== undefined
      ? [`${options.bundleIdentifier}.test`]
      : []),
  ];
  const idViolations = [...new Set(testIdMarkers)]
    .filter((marker) => {
      return bytes.indexOf(marker) !== -1;
    })
    .map((marker) => {
      return `forbidden test identifier "${marker}" in executable ${options.binaryPath}`;
    });
  return [...driverViolations, ...devViolations, ...idViolations];
}

/** Audits binaries, resources, ACLs, and bundled scripts inside `.app`. */
export async function inspectBundleFiles(
  options: Readonly<{
    bundlePath: string;
    executableName: string;
    bundleIdentifier: string;
  }>,
): Promise<string[]> {
  const [binaryViolations, resourceViolations] = await Promise.all([
    _inspectMacOsExecutables(options),
    _inspectBundleResources(options.bundlePath),
  ]);
  return [...binaryViolations, ...resourceViolations];
}

/** Audits optional host capability and built frontend directories for leaks. */
export async function inspectExternalReleaseInputs(
  options: Readonly<{
    capabilitiesDir?: string;
    frontendDistDir?: string;
  }>,
): Promise<string[]> {
  const [capViolations, distViolations] = await Promise.all([
    options.capabilitiesDir !== undefined
      ? _inspectCapabilitiesDir(options.capabilitiesDir)
      : Promise.resolve([]),
    options.frontendDistDir !== undefined
      ? _inspectFrontendDistDir(options.frontendDistDir)
      : Promise.resolve([]),
  ]);
  return [...capViolations, ...distViolations];
}
