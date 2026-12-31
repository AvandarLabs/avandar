/**
 * Chrome font oracle checks covering defect rejection, full codepoint
 * repertoires, stock fixture corpus, literal tabs, and pre-paint rejections.
 */
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { promiseMapSequential, propEq } from "@avandar/utils";
import { FontOracle } from "../../scripts/fonts/fixtures/FontOracle";
import { stockContracts } from "../../src/stock/registry/stockContracts";
import { getTextLayoutFromText } from "../../src/textMetrics/getTextLayoutFromText";
import { getTextRunFromText } from "../../src/textMetrics/getTextRunFromText";
import { CuratedFontInstances } from "../../src/videoTheme/videoFontRegistry/CuratedFontInstances";
import {
  assertOracleAdvance,
  assertOracleIdentity,
  assertOracleNear,
  getOracleContextFromRun,
  getOracleRunFromText,
  makeOracleSampleFromRun,
  makeStyleFromFontInstance,
  PRIMARY_FONT_INSTANCES,
  verifyOracleRuns,
  type OracleFontInstance,
} from "./fontOracleTestHelpers";
import type {
  TextRun,
  TextStyle,
} from "../../src/textMetrics/textMetrics.types";

const CAPTIONS = [
  "Turn scattered data into clear decisions.",
  "Compare results, then share the complete picture.",
  "€1,234.56 − $987.01 (+25%)",
  "AV To WA ff fi ffi fl -> != ===",
  "Ág jŶ é… “Quotes”, punctuation!",
  "0123456789".repeat(30),
];

function _getStrings(input: unknown): string[] {
  if (typeof input === "string") {
    return input.split(/\r?\n/);
  }
  if (Array.isArray(input)) {
    return input.flatMap(_getStrings);
  }
  if (input && typeof input === "object") {
    return Object.values(input).flatMap(_getStrings);
  }
  return [];
}

const FIXTURES = [
  ...new Set(
    Object.values(stockContracts).flatMap((contract) => {
      return [
        contract.defaultInput,
        /* oxlint-disable-next-line avandar/property-helper-callbacks --
           `prop` cannot type a union of array types. */
        ...contract.fixtures.map((fixture) => {
          return fixture.input;
        }),
        /* oxlint-disable-next-line avandar/property-helper-callbacks --
           `prop` cannot type a union of array types. */
        ...contract.bindingExamples.map((fixture) => {
          return fixture.input;
        }),
      ].flatMap(_getStrings);
    }),
  ),
].filter((text) => {
  return text.length > 0;
});
const TAB_FIXTURES = FIXTURES.filter((text) => {
  return text.includes("\t");
});
const ORDINARY_FIXTURES = FIXTURES.filter((text) => {
  return !text.includes("\t");
});

function _isCovered({
  text,
  style,
}: Readonly<{ text: string; style: TextStyle }>): boolean {
  const admitted = new Set([
    ...style.font.coverage.codepoints,
    ...(style.fallbacks ?? []).map(({ binding }) => {
      return binding.codepoint;
    }),
  ]);
  return [...text.normalize("NFC")].every((character) => {
    return admitted.has(character.codePointAt(0)!);
  });
}

async function _verifyRepertoire({
  instance,
  size,
}: Readonly<{ instance: OracleFontInstance; size: number }>): Promise<void> {
  const style = makeStyleFromFontInstance({ instance, fontSize: size });
  const repertoire = [
    ...instance.font.coverage.codepoints,
    ...CuratedFontInstances.getFallbacks(instance).map(({ binding }) => {
      return binding.codepoint;
    }),
  ].map((codepoint) => {
    return String.fromCodePoint(codepoint);
  });
  await verifyOracleRuns({
    runs: [...repertoire, ...CAPTIONS, "e\u0301A"].map((text) => {
      return getOracleRunFromText({ text, style });
    }),
    style,
  });
}

/**
 * Measures the run with each tab replaced by a space, so the native identity
 * check covers the same glyphs without the tab stops.
 */
async function _assertTabFreeIdentity(
  options: Readonly<{ run: TextRun; style: TextStyle }>,
): Promise<void> {
  const { run, style } = options;
  const identityRun = getOracleRunFromText({
    text: run.text.replaceAll("\t", " "),
    style,
  });
  const [identityNative] = await FontOracle.measure([
    makeOracleSampleFromRun({ run: identityRun, style }),
  ]);
  await assertOracleIdentity({
    index: 0,
    run: identityRun,
    native: identityNative,
  });
}

async function _verifyTabRun({
  run,
  style,
  baseline,
}: Readonly<{
  run: TextRun;
  style: TextStyle;
  baseline: number;
}>): Promise<void> {
  const sample = makeOracleSampleFromRun({ run, style });
  await _assertTabFreeIdentity({ run, style });
  const native = await FontOracle.tabs(sample);
  const tolerance = Math.max(0.1, 0.001 * Math.abs(native.width));
  assertOracleNear({
    observed: native.width,
    expected: run.advance,
    tolerance,
    context: `${getOracleContextFromRun(run)} explicit four-space tabs`,
  });
  const observed = await FontOracle.positioned(sample, baseline, "start");
  assertOracleNear({
    observed: observed.svg.caret,
    expected: native.width,
    tolerance,
    context: `${getOracleContextFromRun(run)} tab caret endpoint`,
  });
  run.graphemes.forEach((grapheme, index) => {
    if (grapheme.text !== "\t") {
      assertOracleNear({
        observed: observed.html[index]!.start,
        expected: native.positions[index]!,
        tolerance,
        context: `${getOracleContextFromRun(run)} HTML glyph after tab`,
      });
      assertOracleNear({
        observed: observed.svg.spans[index]!,
        expected: native.positions[index]!,
        tolerance,
        context: `${getOracleContextFromRun(run)} SVG glyph after tab`,
      });
    }
  });
}

async function _verifyWrappedTabs({
  style,
  width,
}: Readonly<{ style: TextStyle; width: number }>): Promise<void> {
  const layout = getTextLayoutFromText({
    text: "A\tB A\tB",
    style,
    constraints: { width, maxLines: 8, breakLongWords: true },
  });
  assert.ok(layout.ok, JSON.stringify(layout));
  assert.ok(
    layout.value.lines.length > 1,
    "Tab fixture must exercise wrapped line placement",
  );
  await promiseMapSequential(layout.value.lines, async (line) => {
    await _verifyTabRun({ run: line.run, style, baseline: line.baseline });
  });
}

async function _verifyFixtures({
  instance,
  size,
}: Readonly<{ instance: OracleFontInstance; size: number }>): Promise<void> {
  const style = makeStyleFromFontInstance({ instance, fontSize: size });
  const accepted = ORDINARY_FIXTURES.filter((text) => {
    return _isCovered({ text, style });
  });
  const rejected = ORDINARY_FIXTURES.filter((text) => {
    return !_isCovered({ text, style });
  });
  rejected.forEach((text) => {
    const result = getTextRunFromText({ text, style });
    assert.ok(
      !result.ok,
      `Unsupported stock fixture painted: ${JSON.stringify(text)}`,
    );
    assert.ok(
      result.issues.some((issue) => {
        return ["unsupported-sequence", "missing-glyph"].includes(issue.reason);
      }),
    );
  });
  await verifyOracleRuns({
    runs: accepted.map((text) => {
      return getOracleRunFromText({ text, style });
    }),
    style,
  });
  await promiseMapSequential(TAB_FIXTURES, async (text) => {
    await _verifyTabRun({
      run: getOracleRunFromText({ text, style }),
      style,
      baseline: 73.375,
    });
  });
  await _verifyWrappedTabs({ style, width: size * 3 });
  console.log(
    `${instance.fontId}/${instance.instanceId} ${size}px fixtures: ${accepted.length} measured, ${TAB_FIXTURES.length} native tab runs, ${rejected.length} rejected before painting`,
  );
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

console.log(
  `Font oracle: ${PRIMARY_FONT_INSTANCES.length} primary instances, ${FIXTURES.length} unique stock fixture strings, including ${TAB_FIXTURES.length} literal tab runs`,
);

test(
  "rejects a wrong test-only digit advance against independent Chrome geometry",
  { timeout: 45000 },
  async () => {
    const style = makeStyleFromFontInstance({
      instance: PRIMARY_FONT_INSTANCES[0]!,
      fontSize: 128,
    });
    const brokenFont = structuredClone(style.font);
    brokenFont.numericVariants.normal.glyphs["49"]!.advance += 40;
    const brokenStyle: TextStyle = { ...style, font: brokenFont };
    const brokenRun = getOracleRunFromText({
      text: "11101",
      style: brokenStyle,
    });
    const [native] = await FontOracle.measure([
      makeOracleSampleFromRun({ run: brokenRun, style: brokenStyle }),
    ]);
    await assertOracleIdentity({ index: 0, run: brokenRun, native });
    assert.throws(() => {
      assertOracleAdvance({ run: brokenRun, native: native! });
    }, /11101.*figtreeStudio\/400.*normal.*128px.*expected browser.*metric geometry/);
    assertOracleAdvance({
      run: getOracleRunFromText({ text: "11101", style }),
      native: native!,
    });
  },
);

test(
  "rejects substituted system fonts before trusting browser geometry",
  { timeout: 45000 },
  async () => {
    const style = makeStyleFromFontInstance({
      instance: PRIMARY_FONT_INSTANCES[0]!,
      fontSize: 128,
    });
    const run = getOracleRunFromText({ text: "Ag01", style });
    const sample = makeOracleSampleFromRun({ run, style });
    sample.attributes.fontFamily = "'Courier New'";
    const [native] = await FontOracle.measure([sample]);
    await assert.rejects(
      assertOracleIdentity({ index: 0, run, native }),
      /Substituted font.*Ag01.*figtreeStudio\/400.*CourierNewPSMT/,
    );
    const [correctNative] = await FontOracle.measure([
      makeOracleSampleFromRun({ run, style }),
    ]);
    await assertOracleIdentity({ index: 0, run, native: correctNative });
    assertOracleAdvance({ run, native: correctNative! });
  },
);

PRIMARY_FONT_INSTANCES.forEach((instance) => {
  [16, 128].forEach((size) => {
    test(
      `${instance.fontId}/${instance.instanceId} ${size}px repertoire and unshaped runs match Chrome advances, ink bounds, and font identity`,
      { timeout: 45000 },
      async () => {
        await _verifyRepertoire({ instance, size });
      },
    );
    test(
      `${instance.fontId}/${instance.instanceId} ${size}px covered stock fixtures and tab runs match Chrome while unsupported strings reject`,
      { timeout: 45000 },
      async () => {
        await _verifyFixtures({ instance, size });
      },
    );
  });
});

test("unsupported scripts, unresolved marks, emoji, bidi and shaping fail before presentation", () => {
  PRIMARY_FONT_INSTANCES.forEach((instance) => {
    const style = makeStyleFromFontInstance({ instance, fontSize: 16 });
    ["界", "👩‍🔬", "العربية", "q\u0301", "abc\u202E", "α"].forEach((text) => {
      const result = getTextRunFromText({ text, style });
      assert.ok(
        !result.ok,
        `${instance.fontId}/${instance.instanceId} ${JSON.stringify(text)}`,
      );
      assert.ok(result.issues.some(propEq("reason", "unsupported-sequence")));
    });
    [
      "kerning",
      "ligatures",
      "contextualAlternates",
      "opticalSizing",
      "synthesis",
    ].forEach((feature) => {
      const result = getTextRunFromText({
        text: "AV fi",
        style: { ...style, features: { [feature]: true } },
      });
      assert.ok(!result.ok);
      assert.ok(result.issues.some(propEq("reason", "unsupported-feature")));
    });
  });
});
