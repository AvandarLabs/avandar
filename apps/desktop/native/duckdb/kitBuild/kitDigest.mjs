/**
 * Deterministic input digest, artifact digest, build-option normalization, and
 * kit manifest helpers for native DuckDB kit builds.
 */
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import {
  KIT_STATIC_ARCHIVES,
  makeExpectedLinkFlagsFromKitRoot,
} from "../recipeHelpers.mjs";
import { sha256Buffer, sha256File } from "../toolchainHelpers.mjs";
import { MODULE_DIR } from "./constants.mjs";

function _canonicalizeJson(value) {
  if (Array.isArray(value)) {
    return value.map((item) => _canonicalizeJson(item));
  }
  if (value !== null && typeof value === "object") {
    return Object.keys(value)
      .sort()
      .reduce((acc, key) => {
        if (value[key] !== undefined) {
          acc[key] = _canonicalizeJson(value[key]);
        }
        return acc;
      }, {});
  }
  return value;
}

/**
 * Applies default values to build options from `inputs.json`. Called by
 * `buildKit` before computing the input digest and invoking `buildNativeKit`.
 */
export function normalizeBuildOptions(rawOptions = {}) {
  return {
    cmakeBuildType: rawOptions.cmakeBuildType ?? "Release",
    extensionStaticBuild: rawOptions.extensionStaticBuild ?? true,
    disableExtensionLoad: rawOptions.disableExtensionLoad ?? true,
    spatialUseGeos: rawOptions.spatialUseGeos ?? true,
    spatialUseNetwork: rawOptions.spatialUseNetwork ?? false,
  };
}

/**
 * Verifies that a source entry's commit ref matches its top-level manifest
 * field and returns the ref. Called by `buildKit` for `duckdb` and
 * `duckdb-spatial`.
 */
export function getVerifiedSourceRef(inputs, sourceName, topLevelField) {
  const source = inputs.sources.find((entry) => entry.name === sourceName);
  if (!source) {
    return inputs[topLevelField];
  }
  const topLevelValue = inputs[topLevelField];
  if (topLevelValue && source.ref && topLevelValue !== source.ref) {
    throw new Error(
      `Commit ref mismatch for '${sourceName}': top-level '${topLevelField}' (${topLevelValue}) does not match source ref (${source.ref})`,
    );
  }
  const ref = source.ref ?? topLevelValue;
  if (!ref) {
    throw new Error(`Missing commit ref for source '${sourceName}'`);
  }
  return ref;
}

function _normalizeSourceDigestEntry(source, recipeModuleDir) {
  return {
    name: source.name,
    version: source.version,
    capiVersion: source.capiVersion ?? null,
    portVersion: source.portVersion ?? null,
    ref: source.ref ?? source.version,
    filename: source.filename,
    sha256: source.sha256,
    sha512: source.sha512 ?? null,
    license: source.license ?? null,
    licenseFile: source.licenseFile ?? null,
    vendoredNotices: [...(source.vendoredNotices ?? [])]
      .map((notice) => ({
        id: notice.id,
        version: notice.version ?? null,
        license: notice.license ?? null,
        sourceRelativePath: notice.sourceRelativePath ?? null,
        repoLicenseFile: notice.repoLicenseFile ?? null,
        repoLicenseFileSha256: notice.repoLicenseFile
          ? sha256File(path.resolve(recipeModuleDir, notice.repoLicenseFile))
          : null,
      }))
      .sort((left, right) => left.id.localeCompare(right.id)),
  };
}

/**
 * Computes the canonical SHA-256 input digest identifying a cached kit build.
 * Called by `buildKit` to derive `<cache>/<target>/<version>/<inputDigest>`.
 */
export function makeInputDigest(options) {
  const {
    target,
    targetConfig,
    deploymentTarget,
    toolchain,
    extensionsCmakeSha256,
    recipeSha256,
    inputs,
    buildOptions,
    recipeModuleDir = MODULE_DIR,
  } = options;

  const normalized = _canonicalizeJson({
    schemaVersion: 3,
    duckdbVersion: inputs.duckdbVersion,
    target,
    targetConfig: {
      osxArch: targetConfig.osxArch,
      lipoArch: targetConfig.lipoArch,
      duckdbPlatform: targetConfig.duckdbPlatform,
    },
    deploymentTarget,
    compilerVersion: toolchain.compilerVersion,
    macosSdkVersion: toolchain.macosSdkVersion,
    extensions: [...inputs.extensions].sort(),
    buildOptions,
    extensionsCmakeSha256,
    recipeSha256,
    sources: [...inputs.sources]
      .map((source) => _normalizeSourceDigestEntry(source, recipeModuleDir))
      .sort((left, right) => left.name.localeCompare(right.name)),
  });

  return sha256Buffer(Buffer.from(JSON.stringify(normalized), "utf8"));
}

function _walkKitFiles(rootDir, currentDir = rootDir) {
  return fs
    .readdirSync(currentDir, { withFileTypes: true })
    .sort((left, right) => left.name.localeCompare(right.name))
    .flatMap((entry) => {
      const fullPath = path.join(currentDir, entry.name);
      if (entry.isDirectory()) {
        return _walkKitFiles(rootDir, fullPath);
      }
      const relativePath = path
        .relative(rootDir, fullPath)
        .split(path.sep)
        .join("/");
      return relativePath === "kit.json" ? [] : [relativePath];
    });
}

/**
 * Computes a deterministic SHA-256 digest over every file inside `kitDir`
 * except `kit.json`. Called by `buildKit` and `validateKit`.
 */
export function makeArtifactDigest(kitDir) {
  const hash = crypto.createHash("sha256");
  _walkKitFiles(kitDir).forEach((relativePath) => {
    const fileBytes = fs.readFileSync(path.join(kitDir, relativePath));
    hash.update(
      `${relativePath}\0${fileBytes.length}\0${sha256Buffer(fileBytes)}\n`,
    );
  });
  return hash.digest("hex");
}

/**
 * Builds a complete `kit.json` manifest object rooted at `kitRoot`. Called by
 * `buildKit` for both staged validation and final atomic publication.
 */
export function makeKitManifest(options) {
  const {
    version,
    target,
    inputDigest,
    artifactDigest,
    kitRoot,
    sourceRoot,
    extensions,
    licenses,
    toolchain,
    build,
  } = options;

  const libDir = path.join(kitRoot, "lib");
  const normalizedLicenses = licenses.map((entry) => {
    const relativePath =
      entry.relativePath ??
      (sourceRoot
        ? path.relative(sourceRoot, entry.path)
        : path.join("licenses", path.basename(entry.path)));
    return {
      name: entry.name,
      version: entry.version,
      license: entry.license,
      path: path.join(kitRoot, relativePath),
    };
  });

  return {
    version,
    target,
    inputDigest,
    artifactDigest,
    includeDir: path.join(kitRoot, "include"),
    library: path.join(libDir, KIT_STATIC_ARCHIVES[0]),
    linkFlags: makeExpectedLinkFlagsFromKitRoot(kitRoot),
    extensions,
    projData: path.join(kitRoot, "share", "proj"),
    licenses: normalizedLicenses,
    sdk: {
      deploymentTarget: toolchain.deploymentTarget,
      macosSdkVersion: toolchain.macosSdkVersion,
      compilerVersion: toolchain.compilerVersion,
    },
    ...(build ? { build } : {}),
  };
}
