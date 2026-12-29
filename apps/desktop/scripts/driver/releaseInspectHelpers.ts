/*
 * Bundle filesystem, stripped-binary, auxiliary directory, capability, and
 * frontend asset auditors used by `releaseGuard`.
 */

import { access, readdir, readFile, realpath, stat } from "node:fs/promises";
import { extname, join, relative } from "node:path";
import {
  FORBIDDEN_BINARY_DEV_ADDRESS_MARKERS,
  FORBIDDEN_BINARY_DRIVER_MARKERS,
  inspectTextForForbiddenPatterns,
} from "./releaseGraphHelpers";
import {
  getConfinedBundleExecutablePath,
  parseAndInspectInfoPlist,
} from "./releasePlistHelpers";
import type { ParsedPlistMetadata } from "./releasePlistHelpers";

export { parseAndInspectInfoPlist };
export type { ParsedPlistMetadata };

type TreeCollection = {
  files: string[];
  violations: string[];
};

const AUXILIARY_EXECUTABLE_DIRS: readonly string[] = [
  "Contents/Frameworks",
  "Contents/Helpers",
  "Contents/PlugIns",
  "Contents/Library",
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

async function _walkSymlinkEntry(
  options: Readonly<{
    fullPath: string;
    visitedDirs: Set<string>;
  }>,
): Promise<TreeCollection> {
  try {
    const targetStats = await stat(options.fullPath);
    if (targetStats.isDirectory()) {
      return _walkTreeWithSymlinks({
        dirPath: options.fullPath,
        visitedDirs: options.visitedDirs,
      });
    }
    return {
      files: targetStats.isFile() ? [options.fullPath] : [],
      violations: [],
    };
  } catch {
    return {
      files: [],
      violations: [`broken symlink in release tree: ${options.fullPath}`],
    };
  }
}

async function _walkTreeWithSymlinks(
  options: Readonly<{
    dirPath: string;
    visitedDirs: Set<string>;
  }>,
): Promise<TreeCollection> {
  const realDir = await realpath(options.dirPath);
  if (options.visitedDirs.has(realDir)) {
    return { files: [], violations: [] };
  }
  options.visitedDirs.add(realDir);

  const entries = await readdir(options.dirPath, { withFileTypes: true });
  const results = await Promise.all(
    entries.map(async (entry): Promise<TreeCollection> => {
      const fullPath = join(options.dirPath, entry.name);
      if (entry.isDirectory()) {
        return _walkTreeWithSymlinks({
          dirPath: fullPath,
          visitedDirs: options.visitedDirs,
        });
      }
      if (entry.isFile()) {
        return { files: [fullPath], violations: [] };
      }
      if (entry.isSymbolicLink()) {
        return _walkSymlinkEntry({
          fullPath,
          visitedDirs: options.visitedDirs,
        });
      }
      return { files: [], violations: [] };
    }),
  );
  return {
    files: results.flatMap((result) => {
      return result.files;
    }),
    violations: results.flatMap((result) => {
      return result.violations;
    }),
  };
}

async function _collectAllFilesFailClosed(
  dirPath: string,
): Promise<TreeCollection> {
  return _walkTreeWithSymlinks({ dirPath, visitedDirs: new Set<string>() });
}

async function _collectMacOsFiles(bundlePath: string): Promise<TreeCollection> {
  try {
    return await _collectAllFilesFailClosed(join(bundlePath, "Contents/MacOS"));
  } catch {
    return {
      files: [],
      violations: [`missing Contents/MacOS directory in ${bundlePath}`],
    };
  }
}

async function _inspectMacOsExecutables(
  options: Readonly<{
    bundlePath: string;
    executableName: string;
    bundleIdentifier: string;
  }>,
): Promise<string[]> {
  const violations: string[] = [];
  let primaryExecutable: string | undefined;

  try {
    primaryExecutable = getConfinedBundleExecutablePath({
      bundlePath: options.bundlePath,
      executableName: options.executableName,
    });
    const primaryStats = await stat(primaryExecutable);
    if (!primaryStats.isFile() || primaryStats.size === 0) {
      violations.push(
        `missing or empty primary executable: ${primaryExecutable}`,
      );
    }
  } catch (error: unknown) {
    const detail = error instanceof Error ? error.message : String(error);
    violations.push(`invalid or missing primary executable: ${detail}`);
  }

  const collected = await _collectMacOsFiles(options.bundlePath);
  const macOsFiles = collected.files;
  violations.push(...collected.violations);
  const binariesToScan =
    primaryExecutable !== undefined && violations.length === 0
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

async function _inspectAuxiliaryExecutableDirs(
  options: Readonly<{
    bundlePath: string;
    bundleIdentifier: string;
  }>,
): Promise<string[]> {
  const findings = await Promise.all(
    AUXILIARY_EXECUTABLE_DIRS.map(async (relDir) => {
      const fullDir = join(options.bundlePath, relDir);
      try {
        const dirStats = await stat(fullDir);
        if (!dirStats.isDirectory()) {
          return [];
        }
      } catch {
        return [];
      }
      const collected = await _collectAllFilesFailClosed(fullDir);
      const binaryViolations = await Promise.all(
        collected.files.map((filePath) => {
          return inspectBinaryForMarkers({
            binaryPath: filePath,
            bundleIdentifier: options.bundleIdentifier,
          });
        }),
      );
      return [...collected.violations, ...binaryViolations.flat()];
    }),
  );
  return findings.flat();
}

async function _inspectCollectedTextFiles(
  options: Readonly<{
    rootDir: string;
    files: readonly string[];
    forceAcl: boolean;
  }>,
): Promise<string[]> {
  const targetFiles = options.forceAcl
    ? options.files
    : options.files.filter((filePath) => {
        return INSPECTABLE_TEXT_EXTENSIONS.has(extname(filePath).toLowerCase());
      });
  const findings = await Promise.all(
    targetFiles.map(async (filePath) => {
      const content = await readFile(filePath, "utf8");
      const relLabel = relative(options.rootDir, filePath);
      const isAclFile =
        options.forceAcl ||
        relLabel.includes("capabilities") ||
        relLabel.includes("permissions");
      return inspectTextForForbiddenPatterns({
        label: relLabel,
        content,
        isAclFile,
        isBundledScriptFile:
          !isAclFile &&
          BUNDLED_SCRIPT_EXTENSIONS.has(extname(filePath).toLowerCase()),
      });
    }),
  );
  return findings.flat();
}

async function _inspectBundleResources(bundlePath: string): Promise<string[]> {
  const resourcesDir = join(bundlePath, "Contents/Resources");
  let collected: TreeCollection;
  try {
    const resStats = await stat(resourcesDir);
    if (!resStats.isDirectory()) {
      return [`missing Contents/Resources directory in ${bundlePath}`];
    }
    collected = await _collectAllFilesFailClosed(resourcesDir);
    if (collected.files.length === 0 && collected.violations.length === 0) {
      return [`empty Contents/Resources directory in ${bundlePath}`];
    }
  } catch {
    return [`missing Contents/Resources directory in ${bundlePath}`];
  }
  const textViolations = await _inspectCollectedTextFiles({
    rootDir: bundlePath,
    files: collected.files,
    forceAcl: false,
  });
  return [...collected.violations, ...textViolations];
}

async function _inspectCapabilitiesDir(
  capabilitiesDir: string,
): Promise<string[]> {
  try {
    const collected = await _collectAllFilesFailClosed(capabilitiesDir);
    if (collected.files.length === 0 && collected.violations.length === 0) {
      return [`missing capability files in ${capabilitiesDir}`];
    }
    const textViolations = await _inspectCollectedTextFiles({
      rootDir: capabilitiesDir,
      files: collected.files,
      forceAcl: true,
    });
    return [...collected.violations, ...textViolations];
  } catch {
    return [`missing capabilities directory: ${capabilitiesDir}`];
  }
}

async function _inspectFrontendDistDir(
  frontendDistDir: string,
): Promise<string[]> {
  try {
    await access(join(frontendDistDir, "index.html"));
    const collected = await _collectAllFilesFailClosed(frontendDistDir);
    const textViolations = await _inspectCollectedTextFiles({
      rootDir: frontendDistDir,
      files: collected.files,
      forceAcl: false,
    });
    return [...collected.violations, ...textViolations];
  } catch {
    return [`missing built frontend index.html in ${frontendDistDir}`];
  }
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

/** Audits binaries, auxiliary dirs, resources, ACLs, and scripts in `.app`. */
export async function inspectBundleFiles(
  options: Readonly<{
    bundlePath: string;
    executableName: string;
    bundleIdentifier: string;
  }>,
): Promise<string[]> {
  const [binaryViolations, auxiliaryViolations, resourceViolations] =
    await Promise.all([
      _inspectMacOsExecutables(options),
      _inspectAuxiliaryExecutableDirs({
        bundlePath: options.bundlePath,
        bundleIdentifier: options.bundleIdentifier,
      }),
      _inspectBundleResources(options.bundlePath),
    ]);
  return [...binaryViolations, ...auxiliaryViolations, ...resourceViolations];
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
