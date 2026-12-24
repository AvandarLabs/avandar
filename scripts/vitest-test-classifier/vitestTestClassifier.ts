import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";

/** Vitest project bucket for routing frontend test files. */
/** Public type for vitest project bucket. */
export type VitestProjectBucket =
  | "node-shared"
  | "node-isolated"
  | "dom-shared"
  | "dom-isolated";

/** Frontend test file paths grouped by execution environment and isolation. */
export type ClassifiedTestFiles = Readonly<
  Record<VitestProjectBucket, readonly string[]>
>;

const SKIPPED_DIR_NAMES = new Set([
  "node_modules",
  ".git",
  "dist",
  "cypress",
  ".idea",
  ".cache",
  ".output",
  ".temp",
  ".agents",
  ".claude",
  ".videos",
  "agent-skills",
  "apps",
  "packages",
  "coverage",
  "playwright-report",
  "test-results",
]);

const TEST_FILE_PATTERN = /\.(test|spec)\.[cm]?[jt]sx?$/;
const DOM_FILE_PATTERN = /\.[cm]?[jt]sx$/;
const EXECUTED_TEST_PATTERN = /\.executed\.test\.ts$/;
const E2E_SPEC_PATTERN = /^tests\/e2e\/.*\.spec\.ts$/;

const DIRECT_ISOLATION_PATTERN =
  /\bvi\.(?:mock|doMock|unmock|stubEnv|stubGlobal|resetModules|mockObject)\s*\(|@vitest-(?:environment|isolate)\b|\bprocess\.env(?:\.|\[)|Object\.defineProperty\s*\(\s*(?:window|document|navigator|globalThis|HTMLElement)\b|\bdelete\s+(?:window|document|globalThis)\b|\bdocument\.documentElement\b|\bi18n\.(?:load|loadAndActivate|activate)\s*\(|\bonlineManager\.(?:setOnline|setEventListener)\s*\(|\bfocusManager\.setFocused\s*\(|\bfake-indexeddb\b|\bindexedDB\b|\bDexie\b|\bAvaDexie\b/;

const IMPORTED_MOCK_PATTERN =
  /\bvi\.(?:mock|doMock|unmock|stubEnv|stubGlobal|resetModules|mockObject)\s*\(|@vitest-isolate\b|\bfake-indexeddb\b|\bindexedDB\b|\bDexie\b|\bAvaDexie\b/;

const STATIC_IMPORT_PATTERN =
  /(?:^|\n)[ \t]*import[ \t]+(?:["']([^"']+)["']|(?!type\b)[^;]+?\bfrom[ \t]+["']([^"']+)["'])/g;

const RESOLVE_EXTENSIONS = [
  "",
  ".ts",
  ".tsx",
  ".js",
  ".jsx",
  ".mts",
  ".cts",
  ".mjs",
  ".cjs",
  "/index.ts",
  "/index.tsx",
  "/index.js",
  "/index.jsx",
] as const;

/**
 * Returns true when test file source contains module mocks, env/global
 * mutations, or explicit directives that require per-file Vitest isolation.
 */
export function doesSourceRequireIsolation(source: string): boolean {
  return DIRECT_ISOLATION_PATTERN.test(source);
}

/**
 * Extracts static relative import specifiers (`./...` or `../...`) from source
 * so local mock fixture helpers can be inspected for `vi.mock` calls.
 */
export function extractRelativeImportSpecifiers(
  source: string,
): readonly string[] {
  return Array.from(source.matchAll(STATIC_IMPORT_PATTERN))
    .map((match) => {
      return match[1] ?? match[2] ?? "";
    })
    .filter((specifier) => {
      return specifier.startsWith("./") || specifier.startsWith("../");
    });
}

function _toPosixRelative({
  repoRootDir,
  absolutePath,
}: {
  repoRootDir: string;
  absolutePath: string;
}): string {
  return path.relative(repoRootDir, absolutePath).split(path.sep).join("/");
}

function _resolveImportFile({
  fromFilePath,
  specifier,
  repoRootDir,
}: {
  fromFilePath: string;
  specifier: string;
  repoRootDir: string;
}): string | undefined {
  const basePath = specifier.startsWith("@/")
    ? path.join(repoRootDir, "src", specifier.slice(2))
    : specifier.startsWith("$/")
      ? path.join(repoRootDir, "shared", specifier.slice(2))
      : path.resolve(path.dirname(fromFilePath), specifier);

  return RESOLVE_EXTENSIONS.map((ext) => {
    return `${basePath}${ext}`;
  }).find((candidate) => {
    return existsSync(candidate) && statSync(candidate).isFile();
  });
}

function _extractLocalImportSpecifiers(source: string): readonly string[] {
  return Array.from(source.matchAll(STATIC_IMPORT_PATTERN))
    .map((match) => {
      return match[1] ?? match[2] ?? "";
    })
    .filter((specifier) => {
      return (
        specifier.startsWith("./") ||
        specifier.startsWith("../") ||
        specifier.startsWith("@/") ||
        specifier.startsWith("$/")
      );
    });
}

function _doesImportedFileContainMocks({
  filePath,
  cache,
}: {
  filePath: string;
  cache: Map<string, boolean>;
}): boolean {
  const cached = cache.get(filePath);
  if (cached !== undefined) {
    return cached;
  }
  const hasMocks = IMPORTED_MOCK_PATTERN.test(readFileSync(filePath, "utf-8"));
  cache.set(filePath, hasMocks);
  return hasMocks;
}

function _collectTestFilePaths({
  currentDir,
  repoRootDir,
}: {
  currentDir: string;
  repoRootDir: string;
}): string[] {
  const entries = readdirSync(currentDir, { withFileTypes: true });
  return entries.flatMap((entry) => {
    if (entry.isDirectory()) {
      if (SKIPPED_DIR_NAMES.has(entry.name)) {
        return [];
      }
      return _collectTestFilePaths({
        currentDir: path.join(currentDir, entry.name),
        repoRootDir,
      });
    }
    if (!entry.isFile() || !TEST_FILE_PATTERN.test(entry.name)) {
      return [];
    }
    const fullPath = path.join(currentDir, entry.name);
    const relativePath = _toPosixRelative({
      repoRootDir,
      absolutePath: fullPath,
    });
    if (
      EXECUTED_TEST_PATTERN.test(relativePath) ||
      E2E_SPEC_PATTERN.test(relativePath)
    ) {
      return [];
    }
    return [fullPath];
  });
}

function _isFileIsolated(options: {
  filePath: string;
  repoRootDir: string;
  importMockCache: Map<string, boolean>;
}): boolean {
  const { filePath, repoRootDir, importMockCache } = options;
  const source = readFileSync(filePath, "utf-8");
  if (doesSourceRequireIsolation(source)) {
    return true;
  }
  return _extractLocalImportSpecifiers(source).some((specifier) => {
    const resolvedPath = _resolveImportFile({
      fromFilePath: filePath,
      specifier,
      repoRootDir,
    });
    if (!resolvedPath) {
      return false;
    }
    return _doesImportedFileContainMocks({
      filePath: resolvedPath,
      cache: importMockCache,
    });
  });
}

/**
 * Walks frontend test files under `repoRootDir` and partitions them into
 * shared (non-isolated) vs isolated Node and DOM Vitest projects.
 */
export function classifyFrontendTestFiles(
  repoRootDir: string,
): ClassifiedTestFiles {
  const importMockCache = new Map<string, boolean>();
  const buckets: Record<VitestProjectBucket, string[]> = {
    "node-shared": [],
    "node-isolated": [],
    "dom-shared": [],
    "dom-isolated": [],
  };

  _collectTestFilePaths({ currentDir: repoRootDir, repoRootDir })
    .sort()
    .forEach((filePath) => {
      const relativePath = _toPosixRelative({
        repoRootDir,
        absolutePath: filePath,
      });
      const isDom = DOM_FILE_PATTERN.test(relativePath);
      const isIsolated = _isFileIsolated({
        filePath,
        repoRootDir,
        importMockCache,
      });
      const bucket: VitestProjectBucket = isDom
        ? isIsolated
          ? "dom-isolated"
          : "dom-shared"
        : isIsolated
          ? "node-isolated"
          : "node-shared";
      buckets[bucket].push(relativePath);
    });

  return buckets;
}
