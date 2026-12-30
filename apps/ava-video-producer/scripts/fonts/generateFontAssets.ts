import { spawnSync } from "node:child_process";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { requireLicense } from "../requireLicense";
import type { FontMetricFallbackBinding } from "../../src/textMetrics/FontMetricRecord.types";

/** Digest bindings consumed by asset verification and the font registry. */
export type FontAssetManifest = {
  schemaVersion: number;
  generatorVersion: string;
  sourcesSha256: string;
  fallbackBindings: FontMetricFallbackBinding[];
  instances: Array<{
    role: "primary" | "symbolFallback";
    fontId: string;
    instanceId: string;
    assetPath: string;
    metricsPath: string;
    assetSha256: string;
    metricsSha256: string;
  }>;
  files: Record<string, string>;
};

/** Offline inputs for font maintenance and isolated regression fixtures. */
export type GenerateFontAssetsInput = {
  sourcesPath: string;
  sourceRoot: string;
  outputRoot: string;
  python: string;
  verify: boolean;
};

/** The one font manifest: generation writes it and the runtime imports it. */
const FONT_MANIFEST_PATH = "src/textMetrics/data/manifest.json";

function _buildStagingOutput(
  input: Readonly<GenerateFontAssetsInput & { stagingRoot: string }>,
): void {
  const result = spawnSync(
    input.python,
    [
      fileURLToPath(new URL("./generateMetrics.py", import.meta.url)),
      "--sources",
      input.sourcesPath,
      "--source-root",
      input.sourceRoot,
      "--output-root",
      input.stagingRoot,
    ],
    { encoding: "utf8", maxBuffer: 8 * 1024 * 1024 },
  );
  if (result.error) {
    throw new Error(`Font generator could not start: ${result.error.message}`);
  }
  if (result.status !== 0) {
    throw new Error(
      result.stderr.trim() || `Font generator exited ${result.status}`,
    );
  }
}

async function _applyOutput(
  input: Readonly<
    GenerateFontAssetsInput & { stagingRoot: string; relative: string }
  >,
): Promise<void> {
  const generated = await fs.readFile(
    path.join(input.stagingRoot, input.relative),
  );
  const destination = path.join(input.outputRoot, input.relative);
  if (input.verify) {
    const committed = await fs
      .readFile(destination)
      .catch((error: NodeJS.ErrnoException) => {
        if (error.code === "ENOENT") {
          return undefined;
        }
        throw error;
      });
    if (!committed?.equals(generated)) {
      throw new Error(
        `${input.relative} drift: committed bytes differ from pinned generation`,
      );
    }
    return;
  }
  await fs.mkdir(path.dirname(destination), { recursive: true });
  await fs.writeFile(destination, generated);
}

/**
 * Generates pinned assets or checks committed bytes without repairing drift.
 * Maintenance commands and regression fixtures use isolated staging output.
 */
export async function generateFontAssets(
  input: Readonly<GenerateFontAssetsInput>,
): Promise<FontAssetManifest> {
  requireLicense();
  const stagingRoot = await fs.mkdtemp(path.join(os.tmpdir(), "font-build-"));
  try {
    _buildStagingOutput({ ...input, stagingRoot });
    const manifest = JSON.parse(
      await fs.readFile(path.join(stagingRoot, FONT_MANIFEST_PATH), "utf8"),
    ) as FontAssetManifest;
    const files = Array.from(
      new Set([...Object.keys(manifest.files), FONT_MANIFEST_PATH]),
    );
    await Promise.all(
      files.map((relative) => {
        return _applyOutput({ ...input, stagingRoot, relative });
      }),
    );
    return manifest;
  } finally {
    await fs.rm(stagingRoot, { recursive: true, force: true });
  }
}
