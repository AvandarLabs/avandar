/*
 * Build-bound sibling Cargo `out/` verification matching embedded Brotli
 * frontend assets and compiled capability ACLs against the release binary.
 */

import { readdir, readFile } from "node:fs/promises";
import { basename, dirname, extname, join, resolve } from "node:path";
import { brotliDecompressSync } from "node:zlib";
import {
  extractLocalScriptSrcs,
  isBinaryCandidateFile,
  mapWithConcurrency,
  validateAclJsonContent,
  validateHtmlAndLocalScripts,
} from "./releaseAssetValidationHelpers";
import { inspectTextForForbiddenPatterns } from "./releaseGraphHelpers";
import {
  BUNDLED_SCRIPT_EXTENSIONS,
  INSPECTABLE_TEXT_EXTENSIONS,
} from "./releaseGuard.constants";

export {
  isBinaryCandidateFile,
  mapWithConcurrency,
  validateAclJsonContent,
  validateHtmlAndLocalScripts,
};

const ASSET_SCAN_CONCURRENCY = 8;
const HTML_EXTENSIONS = new Set([".html", ".htm"]);

type CargoOutCandidate = { outDir: string; assetFiles: string[] };

type MatchedAssetScan = { ext: string; text: string; violations: string[] };

type CargoBuildEvidence = {
  matchedOutDirCount: number;
  foundAcl: boolean;
  foundFrontend: boolean;
  violations: string[];
};

async function _listSortedRegularFiles(dirPath: string): Promise<string[]> {
  const entries = await readdir(dirPath, { withFileTypes: true }).catch(() => {
    return [];
  });
  return entries
    .filter((entry) => {
      return entry.isFile();
    })
    .map((entry) => {
      return join(dirPath, entry.name);
    })
    .sort((left, right) => {
      return left.localeCompare(right);
    });
}

async function _outDirMatchesBinaryHtml(
  options: Readonly<{ assetFiles: readonly string[]; binaryBytes: Buffer }>,
): Promise<boolean> {
  const htmlFiles = options.assetFiles.filter((filePath) => {
    return HTML_EXTENSIONS.has(extname(filePath).toLowerCase());
  });
  if (htmlFiles.length === 0) {
    return false;
  }
  const checks = await mapWithConcurrency({
    items: htmlFiles,
    limit: ASSET_SCAN_CONCURRENCY,
    worker: async (htmlPath) => {
      const rawBytes = await readFile(htmlPath).catch(() => {
        return Buffer.alloc(0);
      });
      return (
        rawBytes.length > 0 && options.binaryBytes.indexOf(rawBytes) !== -1
      );
    },
  });
  return checks.some(Boolean);
}

async function _findMatchingCargoOutDirs(
  options: Readonly<{ bundlePath: string; binaryBytes: Buffer }>,
): Promise<CargoOutCandidate[]> {
  const resolvedBundle = resolve(options.bundlePath);
  if (
    basename(dirname(resolvedBundle)) !== "macos" ||
    basename(dirname(dirname(resolvedBundle))) !== "bundle"
  ) {
    return [];
  }
  const cargoBuildDir = join(resolve(resolvedBundle, "../../.."), "build");
  const buildEntries = await readdir(cargoBuildDir, {
    withFileTypes: true,
  }).catch(() => {
    return [];
  });
  const candidates = buildEntries
    .filter((entry) => {
      return entry.isDirectory() && entry.name.includes("-");
    })
    .map((entry) => {
      return join(cargoBuildDir, entry.name, "out");
    });
  const inspected = await mapWithConcurrency({
    items: candidates,
    limit: ASSET_SCAN_CONCURRENCY,
    worker: async (outDir): Promise<CargoOutCandidate | undefined> => {
      const assetFiles = await _listSortedRegularFiles(
        join(outDir, "tauri-codegen-assets"),
      );
      if (assetFiles.length === 0) {
        return undefined;
      }
      const matches = await _outDirMatchesBinaryHtml({
        assetFiles,
        binaryBytes: options.binaryBytes,
      });
      return matches ? { outDir, assetFiles } : undefined;
    },
  });
  return inspected.filter((item): item is CargoOutCandidate => {
    return item !== undefined;
  });
}

async function _readOptionalUtf8(
  options: Readonly<{ filePath: string; label: string }>,
): Promise<{ content?: string; violation?: string }> {
  try {
    return { content: await readFile(options.filePath, "utf8") };
  } catch (error: unknown) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") {
      return {};
    }
    const detail = error instanceof Error ? error.message : String(error);
    return { violation: `failed to read ${options.label}: ${detail}` };
  }
}

async function _inspectCargoOutAcl(
  outDir: string,
): Promise<{ foundAcl: boolean; violations: string[] }> {
  const [capsFile, manifestsFile] = await Promise.all([
    _readOptionalUtf8({
      filePath: join(outDir, "capabilities.json"),
      label: "cargo-out/capabilities.json",
    }),
    _readOptionalUtf8({
      filePath: join(outDir, "acl-manifests.json"),
      label: "cargo-out/acl-manifests.json",
    }),
  ]);
  const violations: string[] = [
    ...(capsFile.violation !== undefined ? [capsFile.violation] : []),
    ...(manifestsFile.violation !== undefined ? [manifestsFile.violation] : []),
  ];
  const foundAcl = capsFile.content !== undefined;
  if (capsFile.content !== undefined) {
    violations.push(
      ...validateAclJsonContent({
        label: "cargo-out/capabilities.json",
        content: capsFile.content,
        isCapabilityMap: true,
      }),
    );
  }
  if (manifestsFile.content !== undefined) {
    if (manifestsFile.content.trim().length === 0) {
      violations.push("empty cargo-out/acl-manifests.json");
    } else {
      violations.push(
        ...inspectTextForForbiddenPatterns({
          label: "cargo-out/acl-manifests.json",
          content: manifestsFile.content,
          isAclFile: true,
        }),
      );
    }
  }
  return { foundAcl, violations };
}

function _normalizeEmbeddedScriptKey(scriptSrc: string): string | undefined {
  if (scriptSrc.split("/").includes("..")) {
    return undefined;
  }
  return scriptSrc.startsWith("/")
    ? scriptSrc
    : `/${scriptSrc.replace(/^\.\//, "")}`;
}

async function _scanSingleEmbeddedAsset(
  options: Readonly<{ assetPath: string; binaryBytes: Buffer }>,
): Promise<MatchedAssetScan | undefined> {
  const rawBytes = await readFile(options.assetPath);
  if (rawBytes.length === 0 || options.binaryBytes.indexOf(rawBytes) === -1) {
    return undefined;
  }
  const ext = extname(options.assetPath).toLowerCase();
  const fileName = basename(options.assetPath);
  let text: string;
  try {
    text = brotliDecompressSync(rawBytes).toString("utf8");
  } catch {
    return {
      ext,
      text: "",
      violations: [
        `failed to decompress embedded release asset cargo-out/tauri-codegen-assets/${fileName}`,
      ],
    };
  }
  return {
    ext,
    text,
    violations: inspectTextForForbiddenPatterns({
      label: `cargo-out/tauri-codegen-assets/${fileName}`,
      content: text,
      isAclFile: false,
      isBundledScriptFile: BUNDLED_SCRIPT_EXTENSIONS.has(ext),
    }),
  };
}

function _validateEmbeddedHtmlAssets(
  options: Readonly<{
    htmlAssets: readonly MatchedAssetScan[];
    binaryBytes: Buffer;
  }>,
): string[] {
  const nonEmptyHtml = options.htmlAssets.filter((entry) => {
    return entry.text.trim().length > 0;
  });
  if (nonEmptyHtml.length === 0) {
    return ["empty embedded release frontend HTML in Cargo build output"];
  }
  const extracted = nonEmptyHtml.map((entry) => {
    return extractLocalScriptSrcs(entry.text);
  });
  const localSrcs = extracted.flatMap((item) => {
    return item.localSrcs;
  });
  const violations = extracted.flatMap((item) => {
    return item.violations;
  });
  if (localSrcs.length === 0) {
    violations.push("missing local script reference in embedded release HTML");
  }
  localSrcs.forEach((scriptSrc) => {
    const normalizedKey = _normalizeEmbeddedScriptKey(scriptSrc);
    if (
      normalizedKey === undefined ||
      options.binaryBytes.indexOf(normalizedKey) === -1
    ) {
      violations.push(
        `missing embedded release script key "${scriptSrc}" in binary`,
      );
    }
  });
  return violations;
}

async function _inspectCargoOutFrontend(
  options: Readonly<{ assetFiles: readonly string[]; binaryBytes: Buffer }>,
): Promise<{ foundFrontend: boolean; violations: string[] }> {
  const inspectableFiles = options.assetFiles.filter((filePath) => {
    return INSPECTABLE_TEXT_EXTENSIONS.has(extname(filePath).toLowerCase());
  });
  const scans = await mapWithConcurrency({
    items: inspectableFiles,
    limit: ASSET_SCAN_CONCURRENCY,
    worker: async (assetPath) => {
      return _scanSingleEmbeddedAsset({
        assetPath,
        binaryBytes: options.binaryBytes,
      });
    },
  });
  const matched = scans.filter((entry): entry is MatchedAssetScan => {
    return entry !== undefined;
  });
  const htmlAssets = matched.filter((entry) => {
    return HTML_EXTENSIONS.has(entry.ext);
  });
  const scriptAssets = matched.filter((entry) => {
    return (
      BUNDLED_SCRIPT_EXTENSIONS.has(entry.ext) && entry.text.trim().length > 0
    );
  });
  const violations = [
    ...matched.flatMap((entry) => {
      return entry.violations;
    }),
    ..._validateEmbeddedHtmlAssets({
      htmlAssets,
      binaryBytes: options.binaryBytes,
    }),
    ...(scriptAssets.length === 0
      ? ["missing verbatim-embedded release script asset in Cargo build output"]
      : []),
  ];
  return { foundFrontend: htmlAssets.length > 0, violations };
}

async function _auditMatchingCargoOutDirs(
  options: Readonly<{
    matches: readonly CargoOutCandidate[];
    binaryBytes: Buffer;
  }>,
): Promise<CargoBuildEvidence> {
  const audits = await mapWithConcurrency({
    items: options.matches,
    limit: ASSET_SCAN_CONCURRENCY,
    worker: async (match) => {
      const [acl, frontend] = await Promise.all([
        _inspectCargoOutAcl(match.outDir),
        _inspectCargoOutFrontend({
          assetFiles: match.assetFiles,
          binaryBytes: options.binaryBytes,
        }),
      ]);
      return { acl, frontend };
    },
  });
  return {
    matchedOutDirCount: options.matches.length,
    foundAcl: audits.every((audit) => {
      return audit.acl.foundAcl;
    }),
    foundFrontend: audits.every((audit) => {
      return audit.frontend.foundFrontend;
    }),
    violations: audits.flatMap((audit) => {
      return [...audit.acl.violations, ...audit.frontend.violations];
    }),
  };
}

/**
 * Audits every sibling Cargo `out/` directory whose embedded Brotli HTML
 * matches `primaryExecutablePath` verbatim, requiring complete clean ACL and
 * frontend evidence across all matches.
 */
export async function inspectSiblingCargoBuildEvidence(
  options: Readonly<{ bundlePath: string; primaryExecutablePath: string }>,
): Promise<CargoBuildEvidence> {
  let binaryBytes: Buffer;
  try {
    binaryBytes = await readFile(options.primaryExecutablePath);
  } catch {
    return {
      matchedOutDirCount: 0,
      foundAcl: false,
      foundFrontend: false,
      violations: [],
    };
  }
  const matches = await _findMatchingCargoOutDirs({
    bundlePath: options.bundlePath,
    binaryBytes,
  });
  if (matches.length === 0) {
    return {
      matchedOutDirCount: 0,
      foundAcl: false,
      foundFrontend: false,
      violations: [],
    };
  }
  return _auditMatchingCargoOutDirs({ matches, binaryBytes });
}
