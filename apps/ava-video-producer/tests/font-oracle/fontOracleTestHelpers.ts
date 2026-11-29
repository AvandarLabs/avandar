/**
 * Shared style builders, sample builders, and Chrome measurement assertions
 * used across the `tests/font-oracle/*.integration.test.ts` suites.
 */
import assert from "node:assert/strict";
import { promiseMapSequential, propEq } from "@avandar/utils";
import {
  FontOracle,
  type NativeMeasurement,
  type OracleSample,
} from "../../scripts/fonts/fixtures/FontOracle";
import { getTextRunFromText } from "../../src/textMetrics/getTextRunFromText";
import { getTextPresentationFromRun } from "../../src/textMetrics/theme/getTextPresentationFromRun";
import { CuratedFontInstances } from "../../src/videoTheme/videoFontRegistry/CuratedFontInstances";
import type {
  TextRun,
  TextStyle,
} from "../../src/textMetrics/textMetrics.types";

/** One curated font instance record from the producer registry. */
export type OracleFontInstance = (typeof CuratedFontInstances.all)[number];

/** Primary curated font instances certified by the Chrome font oracle. */
export const PRIMARY_FONT_INSTANCES = CuratedFontInstances.all.filter(
  propEq("role", "primary"),
);

/** Ink and raster bounding box edge keys compared against Chrome output. */
export const ORACLE_EDGES = ["xMin", "xMax", "yMin", "yMax"] as const;

/** Text alignment anchors verified in positioned SVG and HTML placement. */
export const ORACLE_ANCHORS = ["start", "middle", "end"] as const;

type StyleOptions = {
  instance: OracleFontInstance;
  fontSize: number;
  tracking?: number;
  figures?: "normal" | "tabular";
};

type NearOptions = {
  observed: number;
  expected: number;
  tolerance: number;
  context: string;
};

/**
 * Builds a generic `TextStyle` with registry fallbacks for one curated font
 * instance at a given size, tracking, and figure mode.
 */
export function makeStyleFromFontInstance({
  instance,
  fontSize,
  tracking = 0,
  figures = "normal",
}: Readonly<StyleOptions>): TextStyle {
  return {
    profile: "generic",
    font: instance.font,
    metricsSha256: instance.metricsSha256,
    fallbacks: CuratedFontInstances.getFallbacks(instance),
    fontSize,
    lineHeight: fontSize * 2,
    tracking,
    figures,
  };
}

/**
 * Measures `text` under `style` and asserts coverage succeeded, returning the
 * measured `TextRun` for Chrome oracle comparison.
 */
export function getOracleRunFromText({
  text,
  style,
}: Readonly<{ text: string; style: TextStyle }>): TextRun {
  const result = getTextRunFromText({ text, style });
  assert.ok(
    result.ok,
    `${style.font.fontId}/${style.font.instanceId} ${JSON.stringify(text)}: ${JSON.stringify(result)}`,
  );
  return result.value;
}

/**
 * Builds the `OracleSample` sent to Chrome from a measured `TextRun` and its
 * `TextStyle`, combining primary and fallback CSS font families.
 */
export function makeOracleSampleFromRun({
  run,
  style,
}: Readonly<{ run: TextRun; style: TextStyle }>): OracleSample {
  const presentation = getTextPresentationFromRun({ style, run });
  assert.ok(presentation.profile === "generic");
  const families = [
    ...new Set([
      presentation.attributes.fontFamily,
      ...presentation.spans.map((span) => {
        return span.fontFamily;
      }),
    ]),
  ];
  return {
    text: run.text,
    advance: run.advance,
    attributes: { ...presentation.attributes, fontFamily: families.join(", ") },
    spans: presentation.spans,
  };
}

/** Formats a diagnostic label identifying the run's text, face, and metrics. */
export function getOracleContextFromRun(run: TextRun): string {
  return `${JSON.stringify(run.text)} ${run.source.fontId}/${run.source.instanceId} ${run.figures} ${run.fontSize}px tracking=${run.tracking}`;
}

/** Asserts an observed Chrome measurement is within `tolerance` of expected. */
export function assertOracleNear({
  observed,
  expected,
  tolerance,
  context,
}: Readonly<NearOptions>): void {
  assert.ok(
    Math.abs(observed - expected) <= tolerance,
    `${context}: browser=${observed}, metric geometry=${expected}, tolerance=${tolerance}`,
  );
}

/** Asserts Chrome's HTML or SVG advance matches the measured `TextRun`. */
export function assertOracleAdvance({
  run,
  native,
  method = "width",
}: Readonly<{
  run: TextRun;
  native: NativeMeasurement;
  method?: "width" | "svgWidth";
}>): void {
  const observed = native[method] - run.tracking;
  assertOracleNear({
    observed,
    expected: run.advance,
    tolerance: Math.max(0.1, 0.001 * Math.abs(observed)),
    context: `${getOracleContextFromRun(run)} expected browser ${method}`,
  });
}

/** Asserts Chrome's ink bounding edges match the measured `TextRun` bounds. */
export function assertOracleInk({
  run,
  native,
}: Readonly<{ run: TextRun; native: NativeMeasurement }>): void {
  const bounds = run.inkBounds;
  if (bounds) {
    ORACLE_EDGES.forEach((edge) => {
      assertOracleNear({
        observed: native[edge],
        expected: bounds[edge],
        tolerance: 1 / 64,
        context: `${getOracleContextFromRun(run)} ${edge}`,
      });
    });
  }
}

/**
 * Asserts Chrome painted the exact curated custom font faces expected for
 * `run` without substituting any system font.
 */
export async function assertOracleIdentity({
  index,
  run,
  native,
}: Readonly<{
  index: number;
  run: TextRun;
  native?: NativeMeasurement;
}>): Promise<void> {
  const observed = (await FontOracle.fonts(index)).filter((font) => {
    return font.glyphCount > 0;
  });
  const expected = [
    ...new Set(
      run.graphemes.map((glyph) => {
        const instance = CuratedFontInstances.all.find((candidate) => {
          return (
            candidate.fontId === glyph.source.fontId &&
            candidate.instanceId === glyph.source.instanceId
          );
        })!;
        return `${instance.font.provenance.familyName.replaceAll(" ", "")}-${glyph.source.weight}`;
      }),
    ),
  ];
  const diagnostic = `${getOracleContextFromRun(run)} expected fonts=${JSON.stringify(expected)}, metric advance=${run.advance}, browser geometry=${JSON.stringify(native)}`;
  assert.ok(
    observed.every((font) => {
      return font.isCustomFont && expected.includes(font.postScriptName);
    }),
    `Substituted font for ${diagnostic}: ${JSON.stringify(observed)}`,
  );
  if (run.text.trim()) {
    expected.forEach((postScriptName) => {
      assert.ok(
        observed.some((font) => {
          return font.postScriptName === postScriptName;
        }),
        `${diagnostic} expected ${postScriptName}, browser=${JSON.stringify(observed)}`,
      );
    });
  }
}

/**
 * Measures a batch of `TextRun` values in Chrome and verifies font identity,
 * HTML width, SVG width, and ink bounds for each run sequentially.
 */
export async function verifyOracleRuns({
  runs,
  style,
}: Readonly<{ runs: readonly TextRun[]; style: TextStyle }>): Promise<void> {
  const native = await FontOracle.measure(
    runs.map((run) => {
      return makeOracleSampleFromRun({ run, style });
    }),
  );
  const indexedRuns = runs.map((run, index) => {
    return { run, index };
  });
  await promiseMapSequential(indexedRuns, async ({ run, index }) => {
    await assertOracleIdentity({ index, run, native: native[index] });
    assertOracleAdvance({ run, native: native[index]! });
    assertOracleAdvance({ run, native: native[index]!, method: "svgWidth" });
    assertOracleInk({ run, native: native[index]! });
  });
}
