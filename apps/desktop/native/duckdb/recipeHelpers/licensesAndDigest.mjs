/**
 * Recipe SHA-256 cache-key hashing and expected third-party license inventory
 * expansion from `inputs.json`.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { sha256Buffer, sha256File } from "../toolchainHelpers.mjs";

const MODULE_DIR = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
);

function _listRelativeMjsFiles(moduleDir, subDirName) {
  const subDirPath = path.join(moduleDir, subDirName);
  if (!fs.existsSync(subDirPath)) {
    return [];
  }
  return fs
    .readdirSync(subDirPath, { withFileTypes: true })
    .filter((entry) => entry.isFile() && entry.name.endsWith(".mjs"))
    .map((entry) => path.posix.join(subDirName, entry.name));
}

function _makeVendoredLicenseEntry(source, notice) {
  if (typeof notice.id !== "string" || notice.id.length === 0) {
    throw new Error(
      `Vendored notice entry under '${source.name}' must define a non-empty id`,
    );
  }
  if (
    typeof notice.version !== "string" ||
    notice.version.trim().length === 0
  ) {
    throw new Error(
      `Vendored notice '${source.name}/${notice.id}' must define an explicit non-empty version`,
    );
  }
  if (notice.version === source.version) {
    throw new Error(
      `Vendored notice '${source.name}/${notice.id}' must not reuse parent version '${source.version}'`,
    );
  }
  if (!notice.sourceRelativePath && !notice.repoLicenseFile) {
    throw new Error(
      `Vendored notice '${source.name}/${notice.id}' must define sourceRelativePath or repoLicenseFile`,
    );
  }
  return {
    name: `${source.name}/${notice.id}`,
    version: notice.version,
    license: notice.license,
    relativePath: `licenses/vendored/${source.name}/${notice.id}.txt`,
    sourceName: source.name,
    ...(notice.sourceRelativePath
      ? { sourceRelativePath: notice.sourceRelativePath }
      : {}),
    ...(notice.repoLicenseFile
      ? { repoLicenseFile: notice.repoLicenseFile }
      : {}),
  };
}

/**
 * Computes a combined SHA-256 digest over `recipeHelpers.mjs`,
 * `buildNativeKit.mjs`, their submodule files, and every committed
 * `repoLicenseFile` listed in `inputs`. Include this value in kit cache keys
 * so edits to build flags, patches, or local notice files trigger a rebuild.
 */
export function getRecipeSha256(inputs, moduleDir = MODULE_DIR) {
  const resolvedInputs =
    inputs ??
    JSON.parse(fs.readFileSync(path.join(moduleDir, "inputs.json"), "utf8"));
  if (!resolvedInputs || !Array.isArray(resolvedInputs.sources)) {
    throw new Error("inputs.sources must be an array");
  }

  const repoLicenseFiles = resolvedInputs.sources.flatMap((source) =>
    (source.vendoredNotices ?? [])
      .map((notice) => notice.repoLicenseFile)
      .filter((relPath) => typeof relPath === "string" && relPath.length > 0),
  );
  const trackedPaths = [
    ...new Set([
      "recipeHelpers.mjs",
      "buildNativeKit.mjs",
      ..._listRelativeMjsFiles(moduleDir, "recipeHelpers"),
      ..._listRelativeMjsFiles(moduleDir, "buildNativeKit"),
      ...repoLicenseFiles,
    ]),
  ].sort();

  const lines = trackedPaths.map((relPath) => {
    const absPath = path.resolve(moduleDir, relPath);
    if (!fs.existsSync(absPath)) {
      throw new Error(`Required build recipe input not found: ${absPath}`);
    }
    return `${relPath}\0${sha256File(absPath)}\n`;
  });

  return sha256Buffer(Buffer.from(lines.join(""), "utf8"));
}

/**
 * Expands `inputs.json` into the complete, deterministically sorted inventory
 * of top-level and vendored third-party license notices expected inside a kit's
 * `licenses/` directory.
 */
export function getExpectedLicenseEntriesFromInputs(inputs) {
  if (!inputs || !Array.isArray(inputs.sources)) {
    throw new Error("inputs.sources must be an array");
  }

  return inputs.sources
    .flatMap((source) => {
      const topLevel = {
        name: source.name,
        version: source.version,
        license: source.license,
        relativePath: `licenses/${source.name}.txt`,
        sourceName: source.name,
        ...(source.licenseFile
          ? { sourceRelativePath: source.licenseFile }
          : {}),
      };
      const vendored = (source.vendoredNotices ?? []).map((notice) =>
        _makeVendoredLicenseEntry(source, notice),
      );
      return [topLevel, ...vendored];
    })
    .sort((left, right) => left.relativePath.localeCompare(right.relativePath));
}
