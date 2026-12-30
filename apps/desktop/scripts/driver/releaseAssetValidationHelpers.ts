/*
 * Bounded-concurrency execution, executable magic-byte probing, and ACL/HTML
 * validators shared across the desktop release guard helpers.
 */

import { open, readFile, realpath, stat } from "node:fs/promises";
import { dirname, extname, resolve } from "node:path";
import { isPathWithinDirectory } from "./driverFileHelpers";
import { inspectTextForForbiddenPatterns } from "./releaseGraphHelpers";

const VALIDATION_CONCURRENCY = 8;

const EXECUTABLE_MAGIC_4_BYTES = new Set([
  "feedface",
  "cefaedfe",
  "feedfacf",
  "cffaedfe",
  "cafebabe",
  "bebafeca",
  "cafebabf",
  "bfbafeca",
  "7f454c46",
]);

const NATIVE_BINARY_EXTENSIONS = new Set([
  ".dylib",
  ".so",
  ".node",
  ".exe",
  ".dll",
]);

const SCRIPT_TAG_PATTERN = /<\s*script\b([^>]*)>/gi;
const SRC_ATTR_PATTERN =
  /(?:^|\s)src\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+))/i;
const EXTERNAL_SRC_PATTERN = /^(?:https?:|data:|blob:|javascript:|\/\/)/i;

function _isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function _hasExecutableMagic(
  options: Readonly<{ header: Buffer; bytesRead: number }>,
): boolean {
  const { header, bytesRead } = options;
  if (bytesRead >= 2) {
    const b0 = header[0];
    const b1 = header[1];
    if ((b0 === 0x4d && b1 === 0x5a) || (b0 === 0x23 && b1 === 0x21)) {
      return true;
    }
  }
  if (bytesRead >= 4) {
    return EXECUTABLE_MAGIC_4_BYTES.has(header.subarray(0, 4).toString("hex"));
  }
  return false;
}

async function _readFileHeader4Bytes(
  filePath: string,
): Promise<{ header: Buffer; bytesRead: number } | { violation: string }> {
  let handle: Awaited<ReturnType<typeof open>> | undefined;
  try {
    handle = await open(filePath, "r");
    const header = Buffer.alloc(4);
    const { bytesRead } = await handle.read(header, 0, 4, 0);
    return { header, bytesRead };
  } catch (error: unknown) {
    const detail = error instanceof Error ? error.message : String(error);
    return { violation: `failed to read header of ${filePath}: ${detail}` };
  } finally {
    await handle?.close().catch(() => {
      return undefined;
    });
  }
}

function _isValidPermissionEntry(entry: unknown): boolean {
  if (typeof entry === "string") {
    return entry.trim().length > 0;
  }
  if (!_isPlainRecord(entry)) {
    return false;
  }
  return (
    typeof entry.identifier === "string" && entry.identifier.trim().length > 0
  );
}

function _isValidCapabilityEntry(entry: unknown): boolean {
  if (!_isPlainRecord(entry)) {
    return false;
  }
  if (
    typeof entry.identifier !== "string" ||
    entry.identifier.trim().length === 0
  ) {
    return false;
  }
  const permissions = entry.permissions;
  return (
    Array.isArray(permissions) &&
    permissions.length > 0 &&
    permissions.every(_isValidPermissionEntry)
  );
}

async function _readConfinedHtml(
  options: Readonly<{ rootDir: string; htmlPath: string }>,
): Promise<{ realRootDir: string; html: string } | { violation: string }> {
  const realRootDir = await realpath(options.rootDir).catch(() => {
    return undefined;
  });
  if (realRootDir === undefined) {
    return {
      violation: `missing release frontend directory: ${options.rootDir}`,
    };
  }
  const realHtmlPath = await realpath(options.htmlPath).catch(() => {
    return undefined;
  });
  if (realHtmlPath === undefined) {
    return { violation: `missing release frontend HTML: ${options.htmlPath}` };
  }
  if (
    !isPathWithinDirectory({
      parentDir: realRootDir,
      candidatePath: realHtmlPath,
    })
  ) {
    return {
      violation: `escaping release frontend HTML "${options.htmlPath}" outside ${options.rootDir}`,
    };
  }
  const html = await readFile(realHtmlPath, "utf8").catch(() => {
    return undefined;
  });
  return html === undefined
    ? { violation: `missing release frontend HTML: ${options.htmlPath}` }
    : { realRootDir, html };
}

async function _validateSingleLocalScript(
  options: Readonly<{
    rootDir: string;
    realRootDir: string;
    htmlDir: string;
    scriptSrc: string;
  }>,
): Promise<string[]> {
  const { rootDir, realRootDir, htmlDir, scriptSrc } = options;
  const targetPath = scriptSrc.startsWith("/")
    ? resolve(rootDir, scriptSrc.slice(1))
    : resolve(htmlDir, scriptSrc);
  if (
    !isPathWithinDirectory({ parentDir: rootDir, candidatePath: targetPath })
  ) {
    return [
      `escaping local script reference "${scriptSrc}" outside ${rootDir}`,
    ];
  }
  const realTargetPath = await realpath(targetPath).catch(() => {
    return undefined;
  });
  if (realTargetPath === undefined) {
    return [`missing referenced local script "${scriptSrc}" in ${rootDir}`];
  }
  if (
    !isPathWithinDirectory({
      parentDir: realRootDir,
      candidatePath: realTargetPath,
    })
  ) {
    return [
      `escaping local script reference "${scriptSrc}" outside ${rootDir}`,
    ];
  }
  const targetStats = await stat(realTargetPath).catch(() => {
    return undefined;
  });
  if (targetStats === undefined) {
    return [`missing referenced local script "${scriptSrc}" in ${rootDir}`];
  }
  return !targetStats.isFile() || targetStats.size === 0
    ? [`empty referenced local script "${scriptSrc}" in ${rootDir}`]
    : [];
}

/**
 * Runs an async worker over `items` with at most `limit` concurrent tasks,
 * returning results in input order for bounded filesystem and asset audits.
 */
export async function mapWithConcurrency<T, R>(
  options: Readonly<{
    items: readonly T[];
    limit: number;
    worker: (item: T) => Promise<R>;
  }>,
): Promise<R[]> {
  const { items, worker } = options;
  if (items.length === 0) {
    return [];
  }
  const results = new Array<R>(items.length);
  const iterator = items.entries();
  const runLane = async (): Promise<void> => {
    const step = iterator.next();
    if (step.done) {
      return;
    }
    const [index, item] = step.value;
    results[index] = await worker(item);
    return runLane();
  };
  const laneCount = Math.min(
    items.length,
    Math.max(1, Math.floor(options.limit)),
  );
  await Promise.all(
    Array.from({ length: laneCount }, () => {
      return runLane();
    }),
  );
  return results;
}

/**
 * Checks whether a bundle file is a binary executable candidate via Unix
 * execute permissions, native binary extensions, or a 4-byte executable magic
 * header without loading large non-executable assets into memory.
 */
export async function isBinaryCandidateFile(
  filePath: string,
): Promise<{ isCandidate: boolean; violation?: string }> {
  let fileStats: Awaited<ReturnType<typeof stat>>;
  try {
    fileStats = await stat(filePath);
  } catch (error: unknown) {
    const detail = error instanceof Error ? error.message : String(error);
    return {
      isCandidate: false,
      violation: `failed to stat bundle file ${filePath}: ${detail}`,
    };
  }
  if (!fileStats.isFile() || fileStats.size === 0) {
    return { isCandidate: false };
  }
  if (
    (fileStats.mode & 0o111) !== 0 ||
    NATIVE_BINARY_EXTENSIONS.has(extname(filePath).toLowerCase())
  ) {
    return { isCandidate: true };
  }
  const headerResult = await _readFileHeader4Bytes(filePath);
  if ("violation" in headerResult) {
    return { isCandidate: false, violation: headerResult.violation };
  }
  return { isCandidate: _hasExecutableMagic(headerResult) };
}

/**
 * Extracts local `<script src="...">` paths from HTML after stripping comments,
 * skipping external URLs and reporting empty `src` attributes as violations.
 */
export function extractLocalScriptSrcs(html: string): {
  localSrcs: string[];
  violations: string[];
} {
  const withoutComments = html.replace(/<!--[\s\S]*?-->/g, "");
  const localSrcs: string[] = [];
  const violations: string[] = [];
  Array.from(withoutComments.matchAll(SCRIPT_TAG_PATTERN)).forEach((match) => {
    const srcMatch = SRC_ATTR_PATTERN.exec(match[1] ?? "");
    if (srcMatch === null) {
      return;
    }
    const rawSrc = (srcMatch[1] ?? srcMatch[2] ?? srcMatch[3] ?? "").trim();
    if (rawSrc.length === 0) {
      violations.push("empty script src attribute in release HTML");
      return;
    }
    if (EXTERNAL_SRC_PATTERN.test(rawSrc)) {
      return;
    }
    const cleanPath = (rawSrc.split(/[?#]/, 1)[0] ?? "").trim();
    if (cleanPath.length === 0) {
      violations.push("empty local script src path in release HTML");
      return;
    }
    localSrcs.push(cleanPath);
  });
  return { localSrcs, violations };
}

/**
 * Validates that a release capability ACL JSON file is non-empty, declares at
 * least one capability with a non-empty `identifier` and `permissions` list,
 * and contains no forbidden driver or development-host patterns.
 */
export function validateAclJsonContent(
  options: Readonly<{
    label: string;
    content: string;
    isCapabilityMap?: boolean;
  }>,
): string[] {
  const patternViolations = inspectTextForForbiddenPatterns({
    label: options.label,
    content: options.content,
    isAclFile: true,
  });
  if (options.content.trim().length === 0) {
    return [
      `empty release capability ACL file: ${options.label}`,
      ...patternViolations,
    ];
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(options.content);
  } catch {
    return [
      `malformed release capability ACL JSON in ${options.label}`,
      ...patternViolations,
    ];
  }
  if (!_isPlainRecord(parsed)) {
    return [
      `invalid release capability ACL object in ${options.label}`,
      ...patternViolations,
    ];
  }
  const entries =
    options.isCapabilityMap === true ? Object.values(parsed) : [parsed];
  if (entries.length === 0 || !entries.every(_isValidCapabilityEntry)) {
    return [
      `invalid or empty capability permissions in ${options.label}`,
      ...patternViolations,
    ];
  }
  return patternViolations;
}

/**
 * Verifies that a release frontend HTML entry file and every referenced local
 * `<script src="...">` stay confined inside `rootDir` (including after symlink
 * resolution) and point to non-empty regular files.
 */
export async function validateHtmlAndLocalScripts(
  options: Readonly<{ rootDir: string; htmlPath: string }>,
): Promise<string[]> {
  const htmlResult = await _readConfinedHtml(options);
  if ("violation" in htmlResult) {
    return [htmlResult.violation];
  }
  if (htmlResult.html.trim().length === 0) {
    return [`empty release frontend HTML: ${options.htmlPath}`];
  }
  const { localSrcs, violations } = extractLocalScriptSrcs(htmlResult.html);
  if (localSrcs.length === 0) {
    return [
      ...violations,
      `missing local script reference in ${options.htmlPath}`,
    ];
  }
  const htmlDir = dirname(options.htmlPath);
  const scriptViolations = await mapWithConcurrency({
    items: localSrcs,
    limit: VALIDATION_CONCURRENCY,
    worker: async (scriptSrc) => {
      return _validateSingleLocalScript({
        rootDir: options.rootDir,
        realRootDir: htmlResult.realRootDir,
        htmlDir,
        scriptSrc,
      });
    },
  });
  return [...violations, ...scriptViolations.flat()];
}
