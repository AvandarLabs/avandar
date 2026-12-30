/**
 * Source archive download and SHA-256 / SHA-512 verification helpers for
 * native DuckDB kit builds.
 */
import fs from "node:fs";
import path from "node:path";
import { runCommand, sha256File, sha512File } from "../toolchainHelpers.mjs";

/**
 * Downloads a single pinned source tarball via `curl`, verifies its SHA-256
 * digest, and atomically moves it into `destinationPath`. Default downloader
 * used by `buildKit`.
 */
export async function downloadArchiveDefault(source, destinationPath) {
  const tempPath = `${destinationPath}.tmp-${process.pid}-${Date.now()}`;
  try {
    await runCommand(
      "curl",
      ["-fsSL", "--retry", "3", "-o", tempPath, source.url],
      { logPrefix: `curl ${source.name}` },
    );
    const actualSha256 = sha256File(tempPath);
    if (actualSha256 !== source.sha256) {
      throw new Error(
        `Source archive digest mismatch for ${source.name}: expected ${source.sha256}, got ${actualSha256}`,
      );
    }
    fs.renameSync(tempPath, destinationPath);
  } catch (error) {
    if (fs.existsSync(tempPath)) {
      fs.rmSync(tempPath, { force: true });
    }
    throw error;
  }
}

/**
 * Ensures every pinned source archive listed in `inputs.sources` is cached on
 * disk and matches its SHA-256 and optional SHA-512 digests. Returns a map of
 * verified source records with `archivePath`. Called by `buildKit`.
 */
export async function acquireAndVerifySources(options) {
  const { inputs, cacheDir, offline, downloadArchive } = options;
  const sourcesDir = path.join(cacheDir, "sources");
  fs.mkdirSync(sourcesDir, { recursive: true });

  const verified = {};
  for (const source of inputs.sources) {
    const archivePath = path.join(sourcesDir, source.filename);
    if (!fs.existsSync(archivePath)) {
      if (offline) {
        throw new Error(
          `Offline build missing pinned source archive for ${source.name}: ${archivePath}`,
        );
      }
      process.stderr.write(
        `[duckdb-kit] Downloading ${source.name} ${source.version}...\n`,
      );
      await downloadArchive(source, archivePath);
    }

    const actualSha256 = sha256File(archivePath);
    if (actualSha256 !== source.sha256) {
      throw new Error(
        `Source archive digest mismatch for ${source.name} (${source.filename}): expected ${source.sha256}, got ${actualSha256}`,
      );
    }
    if (source.sha512) {
      const actualSha512 = sha512File(archivePath);
      if (actualSha512 !== source.sha512) {
        throw new Error(
          `Source archive SHA-512 digest mismatch for ${source.name} (${source.filename}): expected ${source.sha512}, got ${actualSha512}`,
        );
      }
    }

    verified[source.name] = { ...source, archivePath };
  }

  return verified;
}
