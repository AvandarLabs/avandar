/**
 * Chrome font oracle checks covering independent native vertical metrics,
 * derived line baselines, CSS text transforms, and literal data marker paint.
 */
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { promiseMapSequential, prop } from "@avandar/utils";
import {
  FontOracle,
  type NativeMeasurement,
  type OracleSample,
} from "../../scripts/fonts/fixtures/FontOracle";
import { getTextLayoutFromText } from "../../src/textMetrics/getTextLayoutFromText";
import { CuratedFontInstances } from "../../src/videoTheme/videoFontRegistry/CuratedFontInstances";
import {
  assertOracleIdentity,
  assertOracleNear,
  getOracleContextFromRun,
  getOracleRunFromText,
  makeOracleSampleFromRun,
  makeStyleFromFontInstance,
  PRIMARY_FONT_INSTANCES,
} from "./fontOracleTestHelpers";
import { verifyLiteralDataText } from "./verifyLiteralDataText";
import { verifyTextTransforms } from "./verifyTextTransforms";
import type {
  TextRun,
  TextStyle,
} from "../../src/textMetrics/textMetrics.types";

type NativeVertical = Pick<NativeMeasurement, "ascent" | "descent">;

async function _getIndependentVerticals(): Promise<
  ReadonlyMap<string, NativeVertical>
> {
  const styles = CuratedFontInstances.all.map((instance) => {
    return makeStyleFromFontInstance({ instance, fontSize: 10000 });
  });
  const runs = styles.map((style) => {
    return getOracleRunFromText({ text: "Hx", style });
  });
  const native = await FontOracle.measure(
    runs.map((run, index) => {
      return makeOracleSampleFromRun({ run, style: styles[index]! });
    }),
  );
  const indexedRuns = runs.map((run, index) => {
    return { run, index };
  });
  await promiseMapSequential(indexedRuns, async ({ run, index }) => {
    await assertOracleIdentity({ index, run, native: native[index] });
  });
  return new Map<string, NativeVertical>(
    CuratedFontInstances.all.map((instance, index) => {
      return [
        `${instance.fontId}/${instance.instanceId}`,
        {
          ascent: native[index]!.ascent / 10000,
          descent: native[index]!.descent / 10000,
        },
      ];
    }),
  );
}

function _getNativeVerticalFromRun({
  run,
  observations,
}: Readonly<{
  run: TextRun;
  observations: ReadonlyMap<string, NativeVertical>;
}>): NativeVertical {
  const sources = run.graphemes.length
    ? run.graphemes.map(prop("source"))
    : [run.source];
  const metrics = sources.map((source) => {
    const measured = observations.get(`${source.fontId}/${source.instanceId}`);
    assert.ok(
      measured,
      `Missing native vertical source: ${source.fontId}/${source.instanceId}`,
    );
    return measured;
  });
  return {
    ascent: Math.max(...metrics.map(prop("ascent"))) * run.fontSize,
    descent: Math.max(...metrics.map(prop("descent"))) * run.fontSize,
  };
}

async function _verifyNativeLineBaseline({
  sample,
  baseline,
  expected,
  context,
}: Readonly<{
  sample: OracleSample;
  baseline: number;
  expected: number;
  context: string;
}>): Promise<void> {
  const painted = await FontOracle.positioned(sample, baseline, "start");
  assertOracleNear({
    observed: painted.svg.baseline,
    expected,
    tolerance: 1 / 64,
    context: `${context} SVG derived baseline`,
  });
  painted.html.forEach((span) => {
    assertOracleNear({
      observed: span.baseline,
      expected,
      tolerance: 1 / 64,
      context: `${context} HTML derived baseline`,
    });
  });
}

type VerifyLayoutLineBaselinesOptions = {
  text: string;
  style: TextStyle;
  baseline: number;
  run: ReturnType<typeof getOracleRunFromText>;
  sample: OracleSample;
};

async function _verifyLayoutLineBaselines({
  text,
  style,
  baseline,
  run,
  sample,
}: Readonly<VerifyLayoutLineBaselinesOptions>): Promise<void> {
  const layout = getTextLayoutFromText({
    text: `${text}\n${text}`,
    style,
    constraints: { width: 100000, maxLines: 2 },
  });
  assert.ok(layout.ok, JSON.stringify(layout));
  assert.equal(layout.value.lines.length, 2);
  const indexedLines = layout.value.lines.map((line, index) => {
    return { line, index };
  });
  await promiseMapSequential(indexedLines, async ({ line, index }) => {
    const expected = baseline + index * style.lineHeight;
    assertOracleNear({
      observed: line.baseline,
      expected,
      tolerance: 1 / 64,
      context: `${getOracleContextFromRun(run)} layout baseline`,
    });
    await _verifyNativeLineBaseline({
      sample,
      baseline: line.baseline,
      expected,
      context: getOracleContextFromRun(run),
    });
  });
}

async function _verifyDerivedLineBaselines({
  style,
  text,
  observations,
}: Readonly<{
  style: TextStyle;
  text: string;
  observations: ReadonlyMap<string, NativeVertical>;
}>): Promise<void> {
  const run = getOracleRunFromText({ text, style });
  const sample = makeOracleSampleFromRun({ run, style });
  const [native] = await FontOracle.measure([sample]);
  await assertOracleIdentity({ index: 0, run, native });
  const measured = _getNativeVerticalFromRun({ run, observations });
  assertOracleNear({
    observed: measured.ascent,
    expected: run.ascender,
    tolerance: 1 / 64,
    context: `${getOracleContextFromRun(run)} native ascender`,
  });
  assertOracleNear({
    observed: measured.descent,
    expected: run.descender,
    tolerance: 1 / 64,
    context: `${getOracleContextFromRun(run)} native descender`,
  });
  const baseline =
    (style.lineHeight - measured.ascent - measured.descent) / 2 +
    measured.ascent;
  await _verifyLayoutLineBaselines({ text, style, baseline, run, sample });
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

test(
  "independent native vertical metrics place all sources on computed line baselines",
  { timeout: 45000 },
  async () => {
    const observations = await _getIndependentVerticals();
    console.log(
      `Native high-size vertical ratios: ${JSON.stringify([...observations])}`,
    );
    const cases = PRIMARY_FONT_INSTANCES.flatMap((instance) => {
      return [16, 128].flatMap((size) => {
        return ["Ag01", "A↦B␍", "↦", "␍", " "].map((text) => {
          return {
            style: makeStyleFromFontInstance({ instance, fontSize: size }),
            text,
          };
        });
      });
    });
    await promiseMapSequential(cases, async ({ style, text }) => {
      await _verifyDerivedLineBaselines({ style, text, observations });
    });
    const style = makeStyleFromFontInstance({
      instance: PRIMARY_FONT_INSTANCES[0]!,
      fontSize: 16,
    });
    const badStyle: TextStyle = {
      ...style,
      font: { ...style.font, ascender: style.font.ascender + 100 },
    };
    const badRun = getOracleRunFromText({ text: "Ag01", style: badStyle });
    const expected = _getNativeVerticalFromRun({ run: badRun, observations });
    assert.throws(() => {
      assertOracleNear({
        observed: expected.ascent,
        expected: badRun.ascender,
        tolerance: 1 / 64,
        context: "wrong test-only ascender",
      });
    }, /wrong test-only ascender/);
  },
);

test(
  "transformed native CSS and positioned spans share geometry",
  { timeout: 45000 },
  verifyTextTransforms,
);

test(
  "literal marker native advances and rasterized underline paint stay in measured bounds for all admitted faces (72 combinations)",
  verifyLiteralDataText,
);
