/**
 * Committed curated font bytes checked against every digest the font manifest
 * records, so a changed font, metric record, notice or pinned source list
 * fails the ordinary producer suite and names the file. Needs no Python,
 * browser or font inputs.
 */
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { prop, propEq } from "@avandar/utils";
import fontManifest from "../data/manifest.json";

/** A manifest row that binds an asset and a metric record to their digests. */
type DigestBinding = {
  assetPath: string;
  metricsPath: string;
  assetSha256: string;
  metricsSha256: string;
};

/** The parts of the font manifest that record a digest for a file. */
type DigestManifest = {
  sourcesSha256: string;
  instances: readonly DigestBinding[];
  fallbackBindings: readonly DigestBinding[];
  files: Readonly<Record<string, string>>;
};

/** One digest the manifest records for a producer-relative path, and where. */
type RecordedDigest = {
  path: string;
  sha256: string;
  recordedAt: string;
};

/** A path whose bytes are missing or differ from a digest recorded for it. */
type DigestIssue = {
  path: string;
  observedSha256: string | undefined;
  recorded: readonly RecordedDigest[];
};

const PRODUCER_ROOT = fileURLToPath(new URL("../../../", import.meta.url));
const SOURCES_PATH = "scripts/fonts/sources.json";
const CHANGED_FONT_PATH = "public/fonts/inter/400.woff2";
const MISSING_NOTICE_PATH = "public/fonts/inter/OFL.txt";

function _buildBindingDigests(options: {
  bindings: readonly DigestBinding[];
  field: "instances" | "fallbackBindings";
}): RecordedDigest[] {
  return options.bindings.flatMap((binding, index) => {
    return [
      {
        path: binding.assetPath,
        sha256: binding.assetSha256,
        recordedAt: `${options.field}[${index}].assetSha256`,
      },
      {
        path: binding.metricsPath,
        sha256: binding.metricsSha256,
        recordedAt: `${options.field}[${index}].metricsSha256`,
      },
    ];
  });
}

function _buildRecordedDigests(manifest: DigestManifest): RecordedDigest[] {
  return [
    ...Object.entries(manifest.files).map(([filePath, sha256]) => {
      return { path: filePath, sha256, recordedAt: `files["${filePath}"]` };
    }),
    ..._buildBindingDigests({
      bindings: manifest.instances,
      field: "instances",
    }),
    ..._buildBindingDigests({
      bindings: manifest.fallbackBindings,
      field: "fallbackBindings",
    }),
    {
      path: SOURCES_PATH,
      sha256: manifest.sourcesSha256,
      recordedAt: "sourcesSha256",
    },
  ];
}

function _buildRecordedPaths(manifest: DigestManifest): string[] {
  return Array.from(new Set(_buildRecordedDigests(manifest).map(prop("path"))));
}

async function _copyRecordedFiles(options: {
  root: string;
  manifest: DigestManifest;
}): Promise<void> {
  await Promise.all(
    _buildRecordedPaths(options.manifest).map(async (filePath) => {
      const destination = path.join(options.root, filePath);
      await fs.mkdir(path.dirname(destination), { recursive: true });
      await fs.copyFile(path.join(PRODUCER_ROOT, filePath), destination);
    }),
  );
}

async function _readObservedSha256(
  filename: string,
): Promise<string | undefined> {
  const bytes = await fs.readFile(filename).catch((error: unknown) => {
    if (error instanceof Error && "code" in error && error.code === "ENOENT") {
      return undefined;
    }
    throw error;
  });
  return bytes === undefined
    ? undefined
    : createHash("sha256").update(bytes).digest("hex");
}

async function _findDigestIssues(options: {
  root: string;
  manifest: DigestManifest;
}): Promise<DigestIssue[]> {
  const recordedDigests = _buildRecordedDigests(options.manifest);
  const checks = await Promise.all(
    _buildRecordedPaths(options.manifest).map(async (filePath) => {
      return {
        path: filePath,
        observedSha256: await _readObservedSha256(
          path.join(options.root, filePath),
        ),
        recorded: recordedDigests.filter(propEq("path", filePath)),
      };
    }),
  );
  return checks.filter((check) => {
    return check.recorded.some((recorded) => {
      return recorded.sha256 !== check.observedSha256;
    });
  });
}

function _buildDigestIssueLine(issue: DigestIssue): string {
  const recorded = issue.recorded
    .map((entry) => {
      return `${entry.recordedAt} ${entry.sha256}`;
    })
    .join(", ");
  return `${issue.path}: observed ${issue.observedSha256 ?? "no file"}, recorded ${recorded}`;
}

test("every file the font manifest lists matches each digest the manifest records for it", async () => {
  const issues = await _findDigestIssues({
    root: PRODUCER_ROOT,
    manifest: fontManifest,
  });
  assert.equal(issues.length, 0, issues.map(_buildDigestIssueLine).join("\n"));
});

test("one changed byte in a committed curated font is reported at that font's manifest path", async () => {
  const root = await fs.mkdtemp(
    path.join(os.tmpdir(), "font-manifest-digests-"),
  );
  try {
    await _copyRecordedFiles({ root, manifest: fontManifest });
    const fontPath = path.join(root, CHANGED_FONT_PATH);
    const bytes = await fs.readFile(fontPath);
    bytes.writeUInt8(bytes.readUInt8(0) ^ 1, 0);
    await fs.writeFile(fontPath, bytes);
    const issues = await _findDigestIssues({ root, manifest: fontManifest });
    assert.deepEqual(issues.map(prop("path")), [CHANGED_FONT_PATH]);
  } finally {
    await fs.rm(root, { recursive: true, force: true });
  }
});

test("a listed notice missing from disk is reported as missing at its manifest path", async () => {
  const root = await fs.mkdtemp(
    path.join(os.tmpdir(), "font-manifest-digests-"),
  );
  try {
    await _copyRecordedFiles({ root, manifest: fontManifest });
    await fs.rm(path.join(root, MISSING_NOTICE_PATH));
    const issues = await _findDigestIssues({ root, manifest: fontManifest });
    assert.deepEqual(issues.map(_buildDigestIssueLine), [
      `${MISSING_NOTICE_PATH}: observed no file, recorded files["${MISSING_NOTICE_PATH}"] ${fontManifest.files[MISSING_NOTICE_PATH]}`,
    ]);
  } finally {
    await fs.rm(root, { recursive: true, force: true });
  }
});
