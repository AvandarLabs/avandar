/*
 * Full-bundle filesystem, executable, capability, and fail-closed frontend
 * evidence auditors used by `releaseGuard`.
 */

import { readFile, stat } from "node:fs/promises";
import { extname, join, relative } from "node:path";
import { inspectSiblingCargoBuildEvidence } from "./inspectSiblingCargoBuildEvidence";
import { inspectBinaryForPasswordSignIn } from "./passwordSignInPatterns";
import {
  isBinaryCandidateFile,
  mapWithConcurrency,
  validateHtmlAndLocalScripts,
} from "./releaseAssetValidationHelpers";
import {
  BUNDLED_SCRIPT_EXTENSIONS,
  FORBIDDEN_BINARY_DEV_ADDRESS_MARKERS,
  FORBIDDEN_BINARY_DRIVER_MARKERS,
  INSPECTABLE_TEXT_EXTENSIONS,
} from "./releaseAudit.constants";
import { inspectTextForForbiddenPatterns } from "./releaseGraphHelpers";
import { getConfinedBundleExecutablePath } from "./releasePlistHelpers";
import {
  collectAllFilesFailClosed,
  inspectCapabilitiesDir,
  inspectFrontendDistDir,
  isExistingDirectory,
} from "./releaseTreeWalkHelpers";

const FILE_SCAN_CONCURRENCY = 8;

async function _isExistingFile(filePath: string): Promise<boolean> {
  try {
    return (await stat(filePath)).isFile();
  } catch {
    return false;
  }
}

async function _validatePrimaryExecutable(
  options: Readonly<{ bundlePath: string; executableName: string }>,
): Promise<{
  primaryExecutable: string | undefined;
  violation: string | undefined;
}> {
  try {
    const candidate = getConfinedBundleExecutablePath(options);
    const primaryStats = await stat(candidate);
    if (!primaryStats.isFile() || primaryStats.size === 0) {
      return {
        primaryExecutable: undefined,
        violation: `missing or empty primary executable: ${candidate}`,
      };
    }
    return { primaryExecutable: candidate, violation: undefined };
  } catch (error: unknown) {
    const detail = error instanceof Error ? error.message : String(error);
    return {
      primaryExecutable: undefined,
      violation: `invalid or missing primary executable: ${detail}`,
    };
  }
}

async function _validateBundleStructure(
  options: Readonly<{ bundlePath: string; executableName: string }>,
): Promise<{
  primaryExecutable: string | undefined;
  hasResourcesDir: boolean;
  violations: string[];
}> {
  const [hasMacOsDir, hasResourcesDir] = await Promise.all([
    isExistingDirectory(join(options.bundlePath, "Contents/MacOS")),
    isExistingDirectory(join(options.bundlePath, "Contents/Resources")),
  ]);
  const primaryResult = await _validatePrimaryExecutable(options);
  const violations = [
    hasMacOsDir
      ? undefined
      : `missing Contents/MacOS directory in ${options.bundlePath}`,
    hasResourcesDir
      ? undefined
      : `missing Contents/Resources directory in ${options.bundlePath}`,
    primaryResult.violation,
  ].filter((violation): violation is string => {
    return violation !== undefined;
  });
  return {
    primaryExecutable: primaryResult.primaryExecutable,
    hasResourcesDir,
    violations,
  };
}

async function _inspectBundleFileBinary(
  options: Readonly<{
    filePath: string;
    inMacOs: boolean;
    bundleIdentifier: string;
  }>,
): Promise<string[]> {
  if (options.inMacOs) {
    return inspectBinaryForMarkers({
      binaryPath: options.filePath,
      bundleIdentifier: options.bundleIdentifier,
    });
  }
  const candidate = await isBinaryCandidateFile(options.filePath);
  const violations =
    candidate.violation !== undefined ? [candidate.violation] : [];
  if (!candidate.isCandidate) {
    return violations;
  }
  return [
    ...violations,
    ...(await inspectBinaryForMarkers({
      binaryPath: options.filePath,
      bundleIdentifier: options.bundleIdentifier,
    })),
  ];
}

async function _inspectBundleFileText(
  options: Readonly<{ filePath: string; relPath: string }>,
): Promise<string[]> {
  const ext = extname(options.filePath).toLowerCase();
  if (
    options.relPath === "Contents/Info.plist" ||
    !INSPECTABLE_TEXT_EXTENSIONS.has(ext)
  ) {
    return [];
  }
  try {
    const content = await readFile(options.filePath, "utf8");
    const isAclFile =
      options.relPath.includes("capabilities") ||
      options.relPath.includes("permissions");
    return inspectTextForForbiddenPatterns({
      label: options.relPath,
      content,
      isAclFile,
      isBundledScriptFile: !isAclFile && BUNDLED_SCRIPT_EXTENSIONS.has(ext),
    });
  } catch (error: unknown) {
    const detail = error instanceof Error ? error.message : String(error);
    return [`failed to read bundle text file ${options.relPath}: ${detail}`];
  }
}

async function _checkAclEvidence(
  options: Readonly<{
    bundlePath: string;
    capabilitiesDir?: string;
    foundSiblingAcl: boolean;
    matchedSiblingOutDirs: number;
  }>,
): Promise<string[]> {
  if (options.capabilitiesDir !== undefined) {
    return inspectCapabilitiesDir(options.capabilitiesDir);
  }
  if (options.foundSiblingAcl) {
    return [];
  }
  if (options.matchedSiblingOutDirs > 0) {
    return [
      "missing capability/ACL file cargo-out/capabilities.json in matching Cargo build output",
    ];
  }
  const inBundleCapsDir = join(
    options.bundlePath,
    "Contents/Resources/capabilities",
  );
  if (await isExistingDirectory(inBundleCapsDir)) {
    return inspectCapabilitiesDir(inBundleCapsDir);
  }
  return ["missing release capability/ACL evidence"];
}

async function _checkFrontendEvidence(
  options: Readonly<{
    bundlePath: string;
    frontendDistDir?: string;
    foundSiblingFrontend: boolean;
  }>,
): Promise<string[]> {
  if (options.frontendDistDir !== undefined) {
    return inspectFrontendDistDir(options.frontendDistDir);
  }
  if (options.foundSiblingFrontend) {
    return [];
  }
  const inBundleResourcesDir = join(options.bundlePath, "Contents/Resources");
  const inBundleHtmlPath = join(inBundleResourcesDir, "index.html");
  if (await _isExistingFile(inBundleHtmlPath)) {
    return validateHtmlAndLocalScripts({
      rootDir: inBundleResourcesDir,
      htmlPath: inBundleHtmlPath,
    });
  }
  return ["missing release frontend evidence"];
}

/** Scans an executable for driver and password markers even if stripped. */
export async function inspectBinaryForMarkers(
  options: Readonly<{ binaryPath: string; bundleIdentifier?: string }>,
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
  return [
    ...driverViolations,
    ...devViolations,
    ...idViolations,
    ...inspectBinaryForPasswordSignIn({ label: options.binaryPath, bytes }),
  ];
}

async function _inspectSingleBundleFile(
  options: Readonly<{
    bundlePath: string;
    filePath: string;
    primaryExecutable: string | undefined;
    bundleIdentifier: string;
  }>,
): Promise<string[]> {
  const relPath = relative(options.bundlePath, options.filePath);
  const inMacOs =
    relPath.startsWith("Contents/MacOS/") ||
    options.filePath === options.primaryExecutable;
  const [binaryViolations, textViolations] = await Promise.all([
    _inspectBundleFileBinary({
      filePath: options.filePath,
      inMacOs,
      bundleIdentifier: options.bundleIdentifier,
    }),
    _inspectBundleFileText({ filePath: options.filePath, relPath }),
  ]);
  return [...binaryViolations, ...textViolations];
}

function _collectEmptyResourceViolations(
  options: Readonly<{
    bundlePath: string;
    hasResourcesDir: boolean;
    files: readonly string[];
    walkViolationsCount: number;
  }>,
): string[] {
  if (!options.hasResourcesDir || options.walkViolationsCount > 0) {
    return [];
  }
  const hasResourceFiles = options.files.some((filePath) => {
    return relative(options.bundlePath, filePath).startsWith(
      "Contents/Resources/",
    );
  });
  return hasResourceFiles
    ? []
    : [`empty Contents/Resources directory in ${options.bundlePath}`];
}

/** Performs a single full-bundle walk auditing all binaries and text files. */
export async function inspectBundleFiles(
  options: Readonly<{
    bundlePath: string;
    executableName: string;
    bundleIdentifier: string;
  }>,
): Promise<string[]> {
  const [structure, collected] = await Promise.all([
    _validateBundleStructure({
      bundlePath: options.bundlePath,
      executableName: options.executableName,
    }),
    collectAllFilesFailClosed(options.bundlePath),
  ]);
  const emptyResources = _collectEmptyResourceViolations({
    bundlePath: options.bundlePath,
    hasResourcesDir: structure.hasResourcesDir,
    files: collected.files,
    walkViolationsCount: collected.violations.length,
  });
  const filesToScan =
    structure.primaryExecutable !== undefined
      ? [...new Set([structure.primaryExecutable, ...collected.files])]
      : collected.files;
  const perFileViolations = await mapWithConcurrency({
    items: filesToScan,
    limit: FILE_SCAN_CONCURRENCY,
    worker: (filePath) => {
      return _inspectSingleBundleFile({
        bundlePath: options.bundlePath,
        filePath,
        primaryExecutable: structure.primaryExecutable,
        bundleIdentifier: options.bundleIdentifier,
      });
    },
  });
  return [
    ...structure.violations,
    ...collected.violations,
    ...emptyResources,
    ...perFileViolations.flat(),
  ];
}

/**
 * Enforces fail-closed ACL and frontend release evidence across explicit
 * overrides, build-bound sibling Cargo outputs, or in-bundle resources.
 */
export async function inspectReleaseEvidence(
  options: Readonly<{
    bundlePath: string;
    primaryExecutablePath: string | undefined;
    capabilitiesDir?: string;
    frontendDistDir?: string;
  }>,
): Promise<string[]> {
  const needsSibling =
    (options.capabilitiesDir === undefined ||
      options.frontendDistDir === undefined) &&
    options.primaryExecutablePath !== undefined;
  const sibling = needsSibling
    ? await inspectSiblingCargoBuildEvidence({
        bundlePath: options.bundlePath,
        primaryExecutablePath: options.primaryExecutablePath ?? "",
      })
    : {
        matchedOutDirCount: 0,
        foundAcl: false,
        foundFrontend: false,
        violations: [],
      };
  const [aclViolations, frontendViolations] = await Promise.all([
    _checkAclEvidence({
      bundlePath: options.bundlePath,
      capabilitiesDir: options.capabilitiesDir,
      foundSiblingAcl: sibling.foundAcl,
      matchedSiblingOutDirs: sibling.matchedOutDirCount,
    }),
    _checkFrontendEvidence({
      bundlePath: options.bundlePath,
      frontendDistDir: options.frontendDistDir,
      foundSiblingFrontend: sibling.foundFrontend,
    }),
  ]);
  return [...sibling.violations, ...aclViolations, ...frontendViolations];
}

/** Audits optional host capability and built frontend directories for leaks. */
export async function inspectExternalReleaseInputs(
  options: Readonly<{ capabilitiesDir?: string; frontendDistDir?: string }>,
): Promise<string[]> {
  const [capViolations, distViolations] = await Promise.all([
    options.capabilitiesDir !== undefined
      ? inspectCapabilitiesDir(options.capabilitiesDir)
      : Promise.resolve([]),
    options.frontendDistDir !== undefined
      ? inspectFrontendDistDir(options.frontendDistDir)
      : Promise.resolve([]),
  ]);
  return [...capViolations, ...distViolations];
}
