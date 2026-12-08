import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { propEq, valNotEq } from "@avandar/utils";
import { generateFontAssets } from "../../scripts/fonts/generateFontAssets";
import type {
  FontMetricRecord,
  FontMetricFallbackBinding,
} from "../../src/textMetrics/FontMetricRecord.types";

type FixtureSources = {
  families: Array<{ fontId: string; codepoints: number[]; role?: string }>;
  fallbackBindings?: Array<
    Pick<
      FontMetricFallbackBinding,
      | "fontId"
      | "instanceId"
      | "codepoint"
      | "fallbackFontId"
      | "fallbackInstanceId"
      | "fallbackWeight"
    >
  >;
};

const python = path.resolve("scripts/fonts/.venv/bin/python");

async function _createFixture() {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), "producer-fonts-"));
  const sourceRoot = path.join(root, "inputs");
  await fs.mkdir(sourceRoot);
  const result = spawnSync(
    python,
    [new URL("./createFixture.py", import.meta.url).pathname, sourceRoot],
    { encoding: "utf8" },
  );
  assert.equal(result.status, 0, result.stderr);
  return {
    root,
    sourceRoot,
    sourcesPath: path.join(sourceRoot, "sources.json"),
    python,
  };
}

async function _createFallbackFixture(hasTargetGlyph: boolean) {
  const fixture = await _createFixture();
  const source: FixtureSources = JSON.parse(
    await fs.readFile(fixture.sourcesPath, "utf8"),
  );
  const primary = source.families[0]!;
  const symbolSource = {
    ...primary,
    fontId: "fixtureSymbols",
    role: "symbolFallback",
  };
  primary.codepoints = primary.codepoints.filter(valNotEq(0x2192));
  if (!hasTargetGlyph) {
    symbolSource.codepoints = primary.codepoints;
  }
  source.families.push(symbolSource);
  source.fallbackBindings = [
    {
      fontId: "fixture",
      instanceId: "400",
      codepoint: 0x2192,
      fallbackFontId: "fixtureSymbols",
      fallbackInstanceId: "400",
      fallbackWeight: 400,
    },
  ];
  await fs.writeFile(fixture.sourcesPath, JSON.stringify(source));
  return { ...fixture, binding: source.fallbackBindings[0]! };
}

test("two clean font generations have identical asset and canonical metric digests", async () => {
  const fixture = await _createFixture();
  try {
    const first = await generateFontAssets({
      ...fixture,
      outputRoot: path.join(fixture.root, "first"),
      verify: false,
    });
    const second = await generateFontAssets({
      ...fixture,
      outputRoot: path.join(fixture.root, "second"),
      verify: false,
    });
    assert.deepEqual(first, second);
    assert.equal(first.instances.length, 1);
    assert.match(first.instances[0]!.assetSha256, /^[a-f0-9]{64}$/);
    assert.match(first.instances[0]!.metricsSha256, /^[a-f0-9]{64}$/);
  } finally {
    await fs.rm(fixture.root, { recursive: true, force: true });
  }
});

test("verification rejects a changed asset byte without repairing the file", async () => {
  const fixture = await _createFixture();
  try {
    const outputRoot = path.join(fixture.root, "output");
    const manifest = await generateFontAssets({
      ...fixture,
      outputRoot,
      verify: false,
    });
    const filename = path.join(outputRoot, manifest.instances[0]!.assetPath);
    const bytes = await fs.readFile(filename);
    bytes[bytes.length - 1] = bytes[bytes.length - 1]! ^ 1;
    await fs.writeFile(filename, bytes);
    await assert.rejects(
      generateFontAssets({ ...fixture, outputRoot, verify: true }),
      /fixture\/400\.woff2.*drift/,
    );
    assert.deepEqual(await fs.readFile(filename), bytes);
  } finally {
    await fs.rm(fixture.root, { recursive: true, force: true });
  }
});

test("missing required right arrow names the asset and code point", async () => {
  const fixture = await _createFixture();
  try {
    const source: { families: Array<{ codepoints: number[] }> } = JSON.parse(
      await fs.readFile(fixture.sourcesPath, "utf8"),
    );
    source.families[0].codepoints = source.families[0].codepoints.filter(
      valNotEq(0x2192),
    );
    await fs.writeFile(fixture.sourcesPath, JSON.stringify(source));
    await assert.rejects(
      generateFontAssets({
        ...fixture,
        outputRoot: path.join(fixture.root, "output"),
        verify: false,
      }),
      /fixture\/400\.woff2.*U\+2192/,
    );
  } finally {
    await fs.rm(fixture.root, { recursive: true, force: true });
  }
});

test("emitted metrics retain integer bounds, selected vertical metrics and tabular mappings", async () => {
  const fixture = await _createFixture();
  try {
    const outputRoot = path.join(fixture.root, "output");
    const manifest = await generateFontAssets({
      ...fixture,
      outputRoot,
      verify: false,
    });
    const metrics: FontMetricRecord = JSON.parse(
      await fs.readFile(
        path.join(outputRoot, manifest.instances[0]!.metricsPath),
        "utf8",
      ),
    );
    assert.equal(metrics.verticalMetricSource, "OS/2");
    assert.equal(metrics.ascender, 800);
    assert.equal(metrics.descender, 200);
    assert.equal(metrics.capHeight, 700);
    assert.equal(metrics.xHeight, 500);
    assert.deepEqual(metrics.underline, { position: -100, thickness: 50 });
    assert.equal(metrics.numericVariants.tabular.mode, "tnum");
    assert.equal(metrics.numericVariants.tabular.glyphs["48"].advance, 600);
    assert.deepEqual(metrics.glyphs["8594"].bounds, {
      xMin: 0,
      yMin: 0,
      xMax: 500,
      yMax: 500,
    });
  } finally {
    await fs.rm(fixture.root, { recursive: true, force: true });
  }
});

test("explicit symbol fallback preserves an honest primary cmap and binds exact fallback digests", async () => {
  const fixture = await _createFallbackFixture(true);
  try {
    const outputRoot = path.join(fixture.root, "output");
    const manifest = await generateFontAssets({
      ...fixture,
      outputRoot,
      verify: false,
    });
    const primary = manifest.instances.find(propEq("fontId", "fixture"))!;
    const fallback = manifest.instances.find(
      propEq("fontId", "fixtureSymbols"),
    )!;
    const metrics: FontMetricRecord = JSON.parse(
      await fs.readFile(path.join(outputRoot, primary.metricsPath), "utf8"),
    );
    assert.equal(metrics.glyphs["8594"], undefined);
    assert.deepEqual(manifest.fallbackBindings, [
      {
        ...fixture.binding,
        assetPath: fallback.assetPath,
        metricsPath: fallback.metricsPath,
        assetSha256: fallback.assetSha256,
        metricsSha256: fallback.metricsSha256,
      },
    ]);
    const fallbackMetrics: FontMetricRecord = JSON.parse(
      await fs.readFile(path.join(outputRoot, fallback.metricsPath), "utf8"),
    );
    assert.equal(fallbackMetrics.role, "symbolFallback");
    assert.equal(fallbackMetrics.weight, 400);
    assert.equal(fallbackMetrics.glyphs["8594"]?.advance, 600);
  } finally {
    await fs.rm(fixture.root, { recursive: true, force: true });
  }
});

test("a fallback binding without the required target glyph names that target asset", async () => {
  const fixture = await _createFallbackFixture(false);
  try {
    await assert.rejects(
      generateFontAssets({
        ...fixture,
        outputRoot: path.join(fixture.root, "output"),
        verify: false,
      }),
      /fixtureSymbols\/400\.woff2.*U\+2192/,
    );
  } finally {
    await fs.rm(fixture.root, { recursive: true, force: true });
  }
});

test("generation writes the manifest only at the runtime path and verification rejects manifest drift without repair", async () => {
  const fixture = await _createFixture();
  try {
    const outputRoot = path.join(fixture.root, "output");
    const manifest = await generateFontAssets({
      ...fixture,
      outputRoot,
      verify: false,
    });
    const writtenManifestPaths = (
      await fs.readdir(outputRoot, { recursive: true })
    ).filter((relativePath) => {
      return path.basename(relativePath) === "manifest.json";
    });
    assert.deepEqual(writtenManifestPaths, [
      "src/textMetrics/data/manifest.json",
    ]);
    const manifestPath = path.join(
      outputRoot,
      "src/textMetrics/data/manifest.json",
    );
    const manifestBytes = await fs.readFile(manifestPath);
    assert.deepEqual(JSON.parse(manifestBytes.toString()), manifest);
    await fs.writeFile(manifestPath, "changed runtime manifest");
    await assert.rejects(
      generateFontAssets({ ...fixture, outputRoot, verify: true }),
      /src\/textMetrics\/data\/manifest\.json.*drift/,
    );
    assert.equal(
      await fs.readFile(manifestPath, "utf8"),
      "changed runtime manifest",
    );
    await generateFontAssets({ ...fixture, outputRoot, verify: false });
    assert.deepEqual(await fs.readFile(manifestPath), manifestBytes);
  } finally {
    await fs.rm(fixture.root, { recursive: true, force: true });
  }
});

test("quadratic off-curve and composite bounds retain emitted conservative glyph rectangles", async () => {
  const fixture = await _createFixture();
  try {
    const outputRoot = path.join(fixture.root, "output");
    const manifest = await generateFontAssets({
      ...fixture,
      outputRoot,
      verify: false,
    });
    const metrics: FontMetricRecord = JSON.parse(
      await fs.readFile(
        path.join(outputRoot, manifest.instances[0]!.metricsPath),
        "utf8",
      ),
    );
    assert.deepEqual(metrics.glyphs["57"].bounds, {
      xMin: 0,
      yMin: 0,
      xMax: 700,
      yMax: 1000,
    });
    assert.deepEqual(metrics.glyphs["65"].bounds, {
      xMin: -50,
      yMin: -80,
      xMax: 650,
      yMax: 920,
    });
    assert.deepEqual(
      metrics.numericVariants.normal.glyphs["57"].bounds,
      metrics.glyphs["57"].bounds,
    );
    assert.deepEqual(
      metrics.numericVariants.tabular.glyphs["57"].bounds,
      metrics.glyphs["57"].bounds,
    );
  } finally {
    await fs.rm(fixture.root, { recursive: true, force: true });
  }
});

test("tabular metrics retain punctuation, operators and spaces affected by the emitted feature", async () => {
  const fixture = await _createFixture();
  try {
    const outputRoot = path.join(fixture.root, "output");
    const manifest = await generateFontAssets({
      ...fixture,
      outputRoot,
      verify: false,
    });
    const metrics: FontMetricRecord = JSON.parse(
      await fs.readFile(
        path.join(outputRoot, manifest.instances[0]!.metricsPath),
        "utf8",
      ),
    );
    assert.equal(metrics.numericVariants.tabular.glyphs["44"]?.advance, 400);
    assert.equal(metrics.numericVariants.tabular.glyphs["43"]?.advance, 800);
    assert.equal(metrics.numericVariants.tabular.glyphs["32"]?.advance, 400);
    assert.equal(metrics.glyphs["44"].advance, 600);
    assert.equal(metrics.glyphs["43"].advance, 600);
    assert.equal(metrics.glyphs["32"].advance, 600);
    assert.deepEqual(
      new Set(
        Array.from({ length: 10 }, (_, index) => {
          return metrics.numericVariants.tabular.glyphs[String(index + 48)]
            .advance;
        }),
      ),
      new Set([600]),
    );
  } finally {
    await fs.rm(fixture.root, { recursive: true, force: true });
  }
});
