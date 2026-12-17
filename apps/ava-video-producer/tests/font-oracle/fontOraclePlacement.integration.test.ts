/**
 * Chrome font oracle checks covering numeric features, signed tracking,
 * anchored placements, conservative bounds, raster ink, and fractional
 * alphabetic baselines.
 */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import path from "node:path";
import { after, before, test } from "node:test";
import { promiseMapSequential } from "@avandar/utils";
import {
  FontOracle,
  type NativeMeasurement,
  type OracleSample,
} from "../../scripts/fonts/fixtures/FontOracle";
import { getTextBoundsFromRun } from "../../src/textMetrics/getTextBoundsFromRun";
import { CuratedFontInstances } from "../../src/videoTheme/videoFontRegistry/CuratedFontInstances";
import {
  assertOracleAdvance,
  assertOracleIdentity,
  assertOracleInk,
  assertOracleNear,
  getOracleContextFromRun,
  getOracleRunFromText,
  makeOracleSampleFromRun,
  makeStyleFromFontInstance,
  ORACLE_ANCHORS,
  ORACLE_EDGES,
  PRIMARY_FONT_INSTANCES,
  type OracleFontInstance,
} from "./fontOracleTestHelpers";
import type { TextRun } from "../../src/textMetrics/textMetrics.types";

type FeatureCase = {
  instance: OracleFontInstance;
  size: number;
  tracking: number;
  figures: "normal" | "tabular";
  text: string;
};
type Positioned = Awaited<ReturnType<typeof FontOracle.positioned>>;
type Placement = Awaited<ReturnType<typeof FontOracle.placement>>;

const FEATURE_TEXTS = [
  "10,901.25",
  " ()[]{}-,.:;<>≤≥=≠+-−×÷±≈~* ",
  "A↦B␍",
  "0123456789".repeat(30),
];

function _assertAnchoredBounds({
  run,
  native,
  anchor,
  baseline,
}: Readonly<{
  run: TextRun;
  native: NativeMeasurement;
  anchor: (typeof ORACLE_ANCHORS)[number];
  baseline: number;
}>): void {
  if (run.figures !== "normal") {
    return;
  }
  const width = native.width - run.tracking;
  const shift =
    anchor === "middle" ? -width / 2 : anchor === "end" ? -width : 0;
  const expected = {
    xMin: Math.floor((Math.min(0, width, native.xMin) + shift) * 64) / 64,
    xMax: Math.ceil((Math.max(0, width, native.xMax) + shift) * 64) / 64,
    yMin: Math.floor((native.yMin + baseline) * 64) / 64,
    yMax: Math.ceil((native.yMax + baseline) * 64) / 64,
  };
  const actual = getTextBoundsFromRun({ run, anchor, baseline });
  ORACLE_EDGES.forEach((edge) => {
    assertOracleNear({
      observed: expected[edge],
      expected: actual[edge],
      tolerance: 1 / 64,
      context: `${getOracleContextFromRun(run)} conservative ${anchor} ${edge}`,
    });
  });
}

type AssertEndpointsOptions = {
  run: TextRun;
  observed: Positioned["svg"];
  expected: Placement["endpoints"][number];
  factor: number;
  tolerance: number;
};

function _assertEndpoints({
  run,
  observed,
  expected,
  factor,
  tolerance,
}: Readonly<AssertEndpointsOptions>): void {
  assertOracleNear({
    observed: observed.start,
    expected: expected.start + factor * run.tracking,
    tolerance,
    context: `${getOracleContextFromRun(run)} ${expected.anchor} start`,
  });
  assertOracleNear({
    observed: observed.end,
    expected: expected.end + factor * run.tracking - run.tracking,
    tolerance,
    context: `${getOracleContextFromRun(run)} ${expected.anchor} end`,
  });
  assertOracleNear({
    observed: observed.baseline,
    expected: 73.375,
    tolerance: 1 / 64,
    context: `${getOracleContextFromRun(run)} ${expected.anchor} baseline`,
  });
}

type AssertHtmlAnchorOptions = {
  run: TextRun;
  painted: Awaited<ReturnType<typeof FontOracle.positioned>>;
  expected: Placement["endpoints"][number];
  index: number;
  tolerance: number;
  anchor: (typeof ORACLE_ANCHORS)[number];
};

/**
 * Checks the HTML spans of one anchored placement: their overall endpoints and
 * the baseline of each span.
 */
function _assertHtmlAnchor(options: Readonly<AssertHtmlAnchorOptions>): void {
  const { run, painted, expected, index, tolerance, anchor } = options;
  const html = {
    ...painted.svg,
    start: painted.html[0]!.start,
    end: painted.html.at(-1)!.end,
    baseline: painted.html[0]!.baseline,
  };
  _assertEndpoints({
    run,
    observed: html,
    expected,
    factor: index / 2,
    tolerance,
  });
  painted.html.forEach((span) => {
    assertOracleNear({
      observed: span.baseline,
      expected: 73.375,
      tolerance: 1 / 64,
      context: `${getOracleContextFromRun(run)} ${anchor} HTML span baseline`,
    });
  });
}

type VerifyAnchorOptions = {
  run: TextRun;
  sample: OracleSample;
  native: NativeMeasurement;
  expected: Placement["endpoints"][number];
  index: number;
  tolerance: number;
};

async function _verifyAnchor({
  run,
  sample,
  native,
  expected,
  index,
  tolerance,
}: Readonly<VerifyAnchorOptions>): Promise<void> {
  const anchor = ORACLE_ANCHORS[index]!;
  const painted = await FontOracle.positioned(sample, 73.375, anchor);
  assert.ok(
    painted.supported,
    "Pinned Chrome must support alphabetic text-box trimming",
  );
  _assertEndpoints({
    run,
    observed: painted.svg,
    expected,
    factor: index / 2,
    tolerance,
  });
  _assertHtmlAnchor({ run, painted, expected, index, tolerance, anchor });
  _assertAnchoredBounds({ run, native, anchor, baseline: 73.375 });
}

async function _verifyAnchors({
  run,
  sample,
  native,
}: Readonly<{
  run: TextRun;
  sample: OracleSample;
  native: NativeMeasurement;
}>): Promise<void> {
  const placement = await FontOracle.placement(sample);
  const tolerance = Math.max(
    0.1,
    0.001 * Math.abs(native.svgWidth - run.tracking),
  );
  assertOracleNear({
    observed: placement.width - run.tracking,
    expected: run.advance,
    tolerance,
    context: `${getOracleContextFromRun(run)} native HTML advance`,
  });
  const indexedEndpoints = placement.endpoints.map((expected, index) => {
    return { expected, index };
  });
  await promiseMapSequential(indexedEndpoints, async ({ expected, index }) => {
    await _verifyAnchor({ run, sample, native, expected, index, tolerance });
  });
}

async function _verifyRaster({
  run,
  sample,
}: Readonly<{ run: TextRun; sample: OracleSample }>): Promise<void> {
  assert.ok(
    run.inkBounds,
    `${getOracleContextFromRun(run)} must have inkBounds`,
  );
  const predicted = run.inkBounds;
  const native = await FontOracle.raster(sample, false);
  const positioned = await FontOracle.raster(sample, true);
  ORACLE_EDGES.forEach((edge) => {
    const isMinimum = edge.endsWith("Min");
    const rounded = isMinimum
      ? Math.floor(predicted[edge])
      : Math.ceil(predicted[edge]);
    assert.ok(
      isMinimum ? native[edge] >= rounded - 1 : native[edge] <= rounded + 1,
      `${getOracleContextFromRun(run)} raster ink ${edge}=${native[edge]} escapes conservative outward bound=${rounded}`,
    );
    assertOracleNear({
      observed: positioned[edge],
      expected: native[edge],
      tolerance: 1,
      context: `${getOracleContextFromRun(run)} positioned/native raster ${edge}`,
    });
  });
}

async function _verifyFeatureCase({
  instance,
  size,
  tracking,
  figures,
  text,
}: Readonly<FeatureCase>): Promise<void> {
  const style = makeStyleFromFontInstance({
    instance,
    fontSize: size,
    tracking,
    figures,
  });
  const run = getOracleRunFromText({ text, style });
  const sample = makeOracleSampleFromRun({ run, style });
  const [native] = await FontOracle.measure([sample]);
  await assertOracleIdentity({ index: 0, run, native });
  assertOracleAdvance({ run, native: native!, method: "svgWidth" });
  if (figures === "normal") {
    assertOracleAdvance({ run, native: native! });
    assertOracleInk({ run, native: native! });
  }
  await _verifyAnchors({ run, sample, native: native! });
  if (text.length < 100) {
    await _verifyRaster({ run, sample });
  }
}

function _getFeatureCases(instance: OracleFontInstance): FeatureCase[] {
  return [16, 128].flatMap((size) => {
    return [-1.25, 0, 2.5].flatMap((tracking) => {
      return (["normal", "tabular"] as const).flatMap((figures) => {
        return FEATURE_TEXTS.map((text) => {
          return { instance, size, tracking, figures, text };
        });
      });
    });
  });
}

before(
  async () => {
    await FontOracle.start();
  },
  { timeout: 45000 },
);
after(
  async () => {
    await FontOracle.close();
  },
  { timeout: 45000 },
);

PRIMARY_FONT_INSTANCES.forEach((instance) => {
  test(
    `${instance.fontId}/${instance.instanceId} numeric features and signed tracking match Chrome anchors, bounds, and raster ink`,
    { timeout: 45000 },
    async () => {
      await promiseMapSequential(
        _getFeatureCases(instance),
        _verifyFeatureCase,
      );
    },
  );
});

test(
  "presentation spans place HTML on the exact fractional alphabetic baseline",
  { timeout: 45000 },
  async () => {
    const style = makeStyleFromFontInstance({
      instance: PRIMARY_FONT_INSTANCES[0]!,
      fontSize: 16,
    });
    const run = getOracleRunFromText({ text: "Ag01", style });
    const observed = await FontOracle.positioned(
      makeOracleSampleFromRun({ run, style }),
      21.6,
      "start",
    );
    assert.ok(observed.supported);
    observed.html.forEach((span) => {
      assertOracleNear({
        observed: span.baseline,
        expected: 21.6,
        tolerance: 1 / 64,
        context: "Fractional alphabetic baseline",
      });
    });
    const samples = CuratedFontInstances.all.map((instance) => {
      const previewStyle = makeStyleFromFontInstance({
        instance,
        fontSize: 32,
      });
      const text =
        instance.fontId === "symbols"
          ? "Hx01↦✓"
          : instance.fontId === "controlSymbols"
            ? "Hx01␍"
            : "Agj 01 23→";
      return makeOracleSampleFromRun({
        run: getOracleRunFromText({ text, style: previewStyle }),
        style: previewStyle,
      });
    });
    const branch =
      execFileSync("git", ["branch", "--show-current"], {
        encoding: "utf8",
      }).trim() || "detached";
    const slug = branch
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "");
    await FontOracle.capture(
      samples,
      path.resolve("../../.temp", slug, "font-oracle.png"),
    );
  },
);
