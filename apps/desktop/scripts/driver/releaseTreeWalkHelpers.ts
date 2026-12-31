/*
 * Fail-closed directory walking and capability/frontend directory scanners
 * used by `releaseInspectHelpers`.
 */

import { readdir, readFile, realpath, stat } from "node:fs/promises";
import { extname, join, relative } from "node:path";
import {
  mapWithConcurrency,
  validateAclJsonContent,
  validateHtmlAndLocalScripts,
} from "./releaseAssetValidationHelpers";
import {
  BUNDLED_SCRIPT_EXTENSIONS,
  INSPECTABLE_TEXT_EXTENSIONS,
} from "./releaseAudit.constants";
import { inspectTextForForbiddenPatterns } from "./releaseGraphHelpers";
import type { Dirent } from "node:fs";

/** Files and traversal errors collected by a fail-closed directory walk. */
export type TreeCollection = {
  files: string[];
  violations: string[];
};

const DIR_SCAN_CONCURRENCY = 8;

/**
 * Returns true when `dirPath` exists and is a directory; used by release tree
 * and bundle inspectors.
 */
export async function isExistingDirectory(dirPath: string): Promise<boolean> {
  try {
    return (await stat(dirPath)).isDirectory();
  } catch {
    return false;
  }
}

async function _walkSymlinkEntry(
  options: Readonly<{ fullPath: string; visitedDirs: Set<string> }>,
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

async function _walkDirEntry(
  options: Readonly<{
    dirPath: string;
    entry: Dirent;
    visitedDirs: Set<string>;
  }>,
): Promise<TreeCollection> {
  const fullPath = join(options.dirPath, options.entry.name);
  if (options.entry.isDirectory()) {
    return _walkTreeWithSymlinks({
      dirPath: fullPath,
      visitedDirs: options.visitedDirs,
    });
  }
  if (options.entry.isFile()) {
    return { files: [fullPath], violations: [] };
  }
  if (options.entry.isSymbolicLink()) {
    return _walkSymlinkEntry({ fullPath, visitedDirs: options.visitedDirs });
  }
  return { files: [], violations: [] };
}

async function _walkTreeWithSymlinks(
  options: Readonly<{ dirPath: string; visitedDirs: Set<string> }>,
): Promise<TreeCollection> {
  let entries: Dirent[];
  try {
    const realDir = await realpath(options.dirPath);
    if (options.visitedDirs.has(realDir)) {
      return { files: [], violations: [] };
    }
    options.visitedDirs.add(realDir);
    entries = await readdir(options.dirPath, { withFileTypes: true });
  } catch (error: unknown) {
    const detail = error instanceof Error ? error.message : String(error);
    return {
      files: [],
      violations: [
        `failed to read release directory ${options.dirPath}: ${detail}`,
      ],
    };
  }
  const results = await Promise.all(
    entries.map((entry) => {
      return _walkDirEntry({
        dirPath: options.dirPath,
        entry,
        visitedDirs: options.visitedDirs,
      });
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

/** Recursively collects files in `dirPath`, reporting link or read errors. */
export async function collectAllFilesFailClosed(
  dirPath: string,
): Promise<TreeCollection> {
  return _walkTreeWithSymlinks({ dirPath, visitedDirs: new Set<string>() });
}

/** Scans collected text files for forbidden driver, ACL, and dev patterns. */
export async function inspectCollectedTextFiles(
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
  const findings = await mapWithConcurrency({
    items: targetFiles,
    limit: DIR_SCAN_CONCURRENCY,
    worker: async (filePath) => {
      const relLabel = relative(options.rootDir, filePath);
      try {
        const content = await readFile(filePath, "utf8");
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
      } catch (error: unknown) {
        const detail = error instanceof Error ? error.message : String(error);
        return [`failed to read release text file ${relLabel}: ${detail}`];
      }
    },
  });
  return findings.flat();
}

async function _inspectCapabilityJsonFile(
  options: Readonly<{ capabilitiesDir: string; filePath: string }>,
): Promise<string[]> {
  const relLabel = relative(options.capabilitiesDir, options.filePath);
  try {
    const content = await readFile(options.filePath, "utf8");
    return validateAclJsonContent({
      label: relLabel,
      content,
      isCapabilityMap: false,
    });
  } catch (error: unknown) {
    const detail = error instanceof Error ? error.message : String(error);
    return [`failed to read capability file ${relLabel}: ${detail}`];
  }
}

/** Validates a directory of release capability ACL JSON files fail-closed. */
export async function inspectCapabilitiesDir(
  capabilitiesDir: string,
): Promise<string[]> {
  if (!(await isExistingDirectory(capabilitiesDir))) {
    return [`missing capabilities directory: ${capabilitiesDir}`];
  }
  const collected = await collectAllFilesFailClosed(capabilitiesDir);
  const jsonFiles = collected.files.filter((filePath) => {
    return extname(filePath).toLowerCase() === ".json";
  });
  const otherFiles = collected.files.filter((filePath) => {
    return extname(filePath).toLowerCase() !== ".json";
  });
  const missingJson =
    jsonFiles.length === 0 && collected.violations.length === 0
      ? [`missing release capability ACL JSON files in ${capabilitiesDir}`]
      : [];
  const jsonViolations = await mapWithConcurrency({
    items: jsonFiles,
    limit: DIR_SCAN_CONCURRENCY,
    worker: (filePath) => {
      return _inspectCapabilityJsonFile({ capabilitiesDir, filePath });
    },
  });
  const otherViolations = await inspectCollectedTextFiles({
    rootDir: capabilitiesDir,
    files: otherFiles,
    forceAcl: true,
  });
  return [
    ...collected.violations,
    ...missingJson,
    ...jsonViolations.flat(),
    ...otherViolations,
  ];
}

/** Validates a frontend dist directory's HTML, local scripts, and text. */
export async function inspectFrontendDistDir(
  frontendDistDir: string,
): Promise<string[]> {
  if (!(await isExistingDirectory(frontendDistDir))) {
    return [`missing built frontend directory: ${frontendDistDir}`];
  }
  const htmlPath = join(frontendDistDir, "index.html");
  const [htmlViolations, collected] = await Promise.all([
    validateHtmlAndLocalScripts({ rootDir: frontendDistDir, htmlPath }),
    collectAllFilesFailClosed(frontendDistDir),
  ]);
  const textViolations = await inspectCollectedTextFiles({
    rootDir: frontendDistDir,
    files: collected.files,
    forceAcl: false,
  });
  return [...htmlViolations, ...collected.violations, ...textViolations];
}
