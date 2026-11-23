/** Chrome admission checks use native observations as expected geometry. */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import path from "node:path";
import { after, before, test } from "node:test";
import {
  FontOracle,
  type NativeMeasurement,
  type OracleSample,
} from "../../scripts/fonts/fixtures/FontOracle";
import { stockContracts } from "../../src/stock/registry/stockContracts";
import { getTextBoundsFromRun } from "../../src/textMetrics/getTextBoundsFromRun";
import { getTextLayoutFromText } from "../../src/textMetrics/getTextLayoutFromText";
import { getTextRunFromText } from "../../src/textMetrics/getTextRunFromText";
import { getTextPresentationFromRun } from "../../src/textMetrics/theme/getTextPresentationFromRun";
import {
  CURATED_FONT_INSTANCES,
  getFallbacksFromFontInstance,
} from "../../src/videoTheme/videoFontRegistry/CuratedFontInstances";
import { verifyLiteralDataText } from "./verifyLiteralDataText";
import { verifyTextTransforms } from "./verifyTextTransforms";
import type {
  TextRun,
  TextStyle,
} from "../../src/textMetrics/textMetrics.types";

type Instance = (typeof CURATED_FONT_INSTANCES)[number];
type FeatureCase = {
  instance: Instance;
  size: number;
  tracking: number;
  figures: "normal" | "tabular";
  text: string;
};
const PRIMARY = CURATED_FONT_INSTANCES.filter((instance) => {
  return instance.role === "primary";
});
const CAPTIONS = [
  "Turn scattered data into clear decisions.",
  "Compare results, then share the complete picture.",
  "€1,234.56 − $987.01 (+25%)",
  "AV To WA ff fi ffi fl -> != ===",
  "Ág jŶ é… “Quotes”, punctuation!",
  "0123456789".repeat(30),
];
const FEATURE_TEXTS = [
  "10,901.25",
  " ()[]{}-,.:;<>≤≥=≠+-−×÷±≈~* ",
  "A↦B␍",
  "0123456789".repeat(30),
];
const EDGES = ["xMin", "xMax", "yMin", "yMax"] as const;
const ANCHORS = ["start", "middle", "end"] as const;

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
        ...contract.fixtures.map((fixture) => {
          return fixture.input;
        }),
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

async function _forEachSerial<Value>(
  values: readonly Value[],
  visit: (value: Value, index: number) => Promise<void>,
): Promise<void> {
  await values.reduce(async (previous, value, index) => {
    await previous;
    await visit(value, index);
  }, Promise.resolve());
}
function _getStyle(
  instance: Instance,
  fontSize: number,
  tracking = 0,
  figures: "normal" | "tabular" = "normal",
): TextStyle {
  return {
    profile: "generic",
    font: instance.font,
    metricsSha256: instance.metricsSha256,
    fallbacks: getFallbacksFromFontInstance(instance),
    fontSize,
    lineHeight: fontSize * 2,
    tracking,
    figures,
  };
}
function _getRun(text: string, style: TextStyle): TextRun {
  const result = getTextRunFromText({ text, style });
  assert.ok(
    result.ok,
    `${style.font.fontId}/${style.font.instanceId} ${JSON.stringify(text)}: ${JSON.stringify(result)}`,
  );
  return result.value;
}
function _getSample(run: TextRun, style: TextStyle): OracleSample {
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
function _context(run: TextRun): string {
  return `${JSON.stringify(run.text)} ${run.source.fontId}/${run.source.instanceId} ${run.figures} ${run.fontSize}px tracking=${run.tracking}`;
}
function _near(
  observed: number,
  expected: number,
  tolerance: number,
  context: string,
): void {
  assert.ok(
    Math.abs(observed - expected) <= tolerance,
    `${context}: browser=${observed}, metric geometry=${expected}, tolerance=${tolerance}`,
  );
}
function _assertAdvance(
  run: TextRun,
  native: NativeMeasurement,
  method: "width" | "svgWidth" = "width",
): void {
  const observed = native[method] - run.tracking;
  _near(
    observed,
    run.advance,
    Math.max(0.1, 0.001 * Math.abs(observed)),
    `${_context(run)} expected browser ${method}`,
  );
}
function _assertInk(run: TextRun, native: NativeMeasurement): void {
  const bounds = run.inkBounds;
  if (bounds) {
    EDGES.forEach((edge) => {
      _near(native[edge], bounds[edge], 1 / 64, `${_context(run)} ${edge}`);
    });
  }
}
async function _assertIdentity(
  index: number,
  run: TextRun,
  native?: NativeMeasurement,
): Promise<void> {
  const observed = (await FontOracle.fonts(index)).filter((font) => {
    return font.glyphCount > 0;
  });
  const expected = [
    ...new Set(
      run.graphemes.map((glyph) => {
        const instance = CURATED_FONT_INSTANCES.find((candidate) => {
          return (
            candidate.fontId === glyph.source.fontId &&
            candidate.instanceId === glyph.source.instanceId
          );
        })!;
        return `${instance.font.provenance.familyName.replaceAll(" ", "")}-${glyph.source.weight}`;
      }),
    ),
  ];
  const diagnostic = `${_context(run)} expected fonts=${JSON.stringify(expected)}, metric advance=${run.advance}, browser geometry=${JSON.stringify(native)}`;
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
async function _verifyRuns(runs: TextRun[], style: TextStyle): Promise<void> {
  const native = await FontOracle.measure(
    runs.map((run) => {
      return _getSample(run, style);
    }),
  );
  await _forEachSerial(runs, async (run, index) => {
    await _assertIdentity(index, run, native[index]);
    _assertAdvance(run, native[index]!);
    _assertAdvance(run, native[index]!, "svgWidth");
    _assertInk(run, native[index]!);
  });
}
function _isCovered(text: string, style: TextStyle): boolean {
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
async function _verifyRepertoire(
  instance: Instance,
  size: number,
): Promise<void> {
  const style = _getStyle(instance, size);
  const repertoire = [
    ...instance.font.coverage.codepoints,
    ...getFallbacksFromFontInstance(instance).map(({ binding }) => {
      return binding.codepoint;
    }),
  ].map((codepoint) => {
    return String.fromCodePoint(codepoint);
  });
  await _verifyRuns(
    [...repertoire, ...CAPTIONS, "e\u0301A"].map((text) => {
      return _getRun(text, style);
    }),
    style,
  );
}
async function _verifyTabRun(
  run: TextRun,
  style: TextStyle,
  baseline: number,
): Promise<void> {
  const sample = _getSample(run, style);
  const identity = _getRun(run.text.replaceAll("\t", " "), style);
  const [identityNative] = await FontOracle.measure([
    _getSample(identity, style),
  ]);
  await _assertIdentity(0, identity, identityNative);
  const native = await FontOracle.tabs(sample);
  const tolerance = Math.max(0.1, 0.001 * Math.abs(native.width));
  _near(
    native.width,
    run.advance,
    tolerance,
    `${_context(run)} explicit four-space tabs`,
  );
  const observed = await FontOracle.positioned(sample, baseline, "start");
  _near(
    observed.svg.caret,
    native.width,
    tolerance,
    `${_context(run)} tab caret endpoint`,
  );
  run.graphemes.forEach((grapheme, index) => {
    if (grapheme.text !== "\t") {
      _near(
        observed.html[index]!.start,
        native.positions[index]!,
        tolerance,
        `${_context(run)} HTML glyph after tab`,
      );
      _near(
        observed.svg.spans[index]!,
        native.positions[index]!,
        tolerance,
        `${_context(run)} SVG glyph after tab`,
      );
    }
  });
}
async function _verifyWrappedTabs(
  style: TextStyle,
  width: number,
): Promise<void> {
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
  await _forEachSerial(layout.value.lines, async (line) => {
    await _verifyTabRun(line.run, style, line.baseline);
  });
}
async function _verifyFixtures(
  instance: Instance,
  size: number,
): Promise<void> {
  const style = _getStyle(instance, size);
  const accepted = ORDINARY_FIXTURES.filter((text) => {
    return _isCovered(text, style);
  });
  const rejected = ORDINARY_FIXTURES.filter((text) => {
    return !_isCovered(text, style);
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
  await _verifyRuns(
    accepted.map((text) => {
      return _getRun(text, style);
    }),
    style,
  );
  await _forEachSerial(TAB_FIXTURES, async (text) => {
    await _verifyTabRun(_getRun(text, style), style, 73.375);
  });
  await _verifyWrappedTabs(style, size * 3);
  console.log(
    `${instance.fontId}/${instance.instanceId} ${size}px fixtures: ${accepted.length} measured, ${TAB_FIXTURES.length} native tab runs, ${rejected.length} rejected before painting`,
  );
}
function _assertAnchoredBounds(
  run: TextRun,
  native: NativeMeasurement,
  anchor: (typeof ANCHORS)[number],
  baseline: number,
): void {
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
  EDGES.forEach((edge) => {
    _near(
      expected[edge],
      actual[edge],
      1 / 64,
      `${_context(run)} conservative ${anchor} ${edge}`,
    );
  });
}
type Positioned = Awaited<ReturnType<typeof FontOracle.positioned>>;
type Placement = Awaited<ReturnType<typeof FontOracle.placement>>;
function _assertEndpoints(
  run: TextRun,
  observed: Positioned["svg"],
  expected: Placement["endpoints"][number],
  factor: number,
  tolerance: number,
): void {
  _near(
    observed.start,
    expected.start + factor * run.tracking,
    tolerance,
    `${_context(run)} ${expected.anchor} start`,
  );
  _near(
    observed.end,
    expected.end + factor * run.tracking - run.tracking,
    tolerance,
    `${_context(run)} ${expected.anchor} end`,
  );
  _near(
    observed.baseline,
    73.375,
    1 / 64,
    `${_context(run)} ${expected.anchor} baseline`,
  );
}
async function _verifyAnchor(
  run: TextRun,
  sample: OracleSample,
  native: NativeMeasurement,
  expected: Placement["endpoints"][number],
  index: number,
  tolerance: number,
): Promise<void> {
  const anchor = ANCHORS[index]!;
  const painted = await FontOracle.positioned(sample, 73.375, anchor);
  assert.ok(
    painted.supported,
    "Pinned Chrome must support alphabetic text-box trimming",
  );
  _assertEndpoints(run, painted.svg, expected, index / 2, tolerance);
  const html = {
    ...painted.svg,
    start: painted.html[0]!.start,
    end: painted.html.at(-1)!.end,
    baseline: painted.html[0]!.baseline,
  };
  _assertEndpoints(run, html, expected, index / 2, tolerance);
  painted.html.forEach((span) => {
    _near(
      span.baseline,
      73.375,
      1 / 64,
      `${_context(run)} ${anchor} HTML span baseline`,
    );
  });
  _assertAnchoredBounds(run, native, anchor, 73.375);
}
async function _verifyAnchors(
  run: TextRun,
  sample: OracleSample,
  native: NativeMeasurement,
): Promise<void> {
  const placement = await FontOracle.placement(sample);
  const tolerance = Math.max(
    0.1,
    0.001 * Math.abs(native.svgWidth - run.tracking),
  );
  _near(
    placement.width - run.tracking,
    run.advance,
    tolerance,
    `${_context(run)} native HTML advance`,
  );
  await _forEachSerial(placement.endpoints, async (expected, index) => {
    await _verifyAnchor(run, sample, native, expected, index, tolerance);
  });
}
async function _verifyRaster(
  run: TextRun,
  sample: OracleSample,
): Promise<void> {
  const predicted = run.inkBounds!;
  const native = await FontOracle.raster(sample, false);
  const positioned = await FontOracle.raster(sample, true);
  EDGES.forEach((edge) => {
    const isMinimum = edge.endsWith("Min");
    const rounded = isMinimum
      ? Math.floor(predicted[edge])
      : Math.ceil(predicted[edge]);
    assert.ok(
      isMinimum ? native[edge] >= rounded - 1 : native[edge] <= rounded + 1,
      `${_context(run)} raster ink ${edge}=${native[edge]} escapes conservative outward bound=${rounded}`,
    );
    _near(
      positioned[edge],
      native[edge],
      1,
      `${_context(run)} positioned/native raster ${edge}`,
    );
  });
}
async function _verifyFeatureCase({
  instance,
  size,
  tracking,
  figures,
  text,
}: FeatureCase): Promise<void> {
  const style = _getStyle(instance, size, tracking, figures);
  const run = _getRun(text, style);
  const sample = _getSample(run, style);
  const [native] = await FontOracle.measure([sample]);
  await _assertIdentity(0, run, native);
  _assertAdvance(run, native!, "svgWidth");
  if (figures === "normal") {
    _assertAdvance(run, native!);
    _assertInk(run, native!);
  }
  await _verifyAnchors(run, sample, native!);
  if (text.length < 100) {
    await _verifyRaster(run, sample);
  }
}
function _getFeatureCases(instance: Instance): FeatureCase[] {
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

test(
  "rejects a wrong test-only digit advance against independent Chrome geometry",
  { timeout: 45000 },
  async () => {
    const style = _getStyle(PRIMARY[0]!, 128);
    const brokenFont = structuredClone(style.font);
    brokenFont.numericVariants.normal.glyphs["49"]!.advance += 40;
    const brokenStyle: TextStyle = { ...style, font: brokenFont };
    const brokenRun = _getRun("11101", brokenStyle);
    const [native] = await FontOracle.measure([
      _getSample(brokenRun, brokenStyle),
    ]);
    await _assertIdentity(0, brokenRun, native);
    assert.throws(() => {
      _assertAdvance(brokenRun, native!);
    }, /11101.*figtreeStudio\/400.*normal.*128px.*expected browser.*metric geometry/);
    _assertAdvance(_getRun("11101", style), native!);
  },
);

test(
  "rejects substituted system fonts before trusting browser geometry",
  { timeout: 45000 },
  async () => {
    const style = _getStyle(PRIMARY[0]!, 128);
    const run = _getRun("Ag01", style);
    const sample = _getSample(run, style);
    sample.attributes.fontFamily = "'Courier New'";
    const [native] = await FontOracle.measure([sample]);
    await assert.rejects(
      _assertIdentity(0, run, native),
      /Substituted font.*Ag01.*figtreeStudio\/400.*CourierNewPSMT/,
    );
    const [correctNative] = await FontOracle.measure([_getSample(run, style)]);
    await _assertIdentity(0, run, correctNative);
    _assertAdvance(run, correctNative!);
  },
);

PRIMARY.forEach((instance) => {
  [16, 128].forEach((size) => {
    test(
      `${instance.fontId}/${instance.instanceId} ${size}px full repertoire and unshaped runs`,
      { timeout: 45000 },
      async () => {
        await _verifyRepertoire(instance, size);
      },
    );
  });
  test(
    `${instance.fontId}/${instance.instanceId} numeric features, signed tracking and placements`,
    { timeout: 45000 },
    async () => {
      await _forEachSerial(_getFeatureCases(instance), _verifyFeatureCase);
    },
  );
});

test(
  "presentation spans place HTML on the exact fractional alphabetic baseline",
  { timeout: 45000 },
  async () => {
    const style = _getStyle(PRIMARY[0]!, 16);
    const run = _getRun("Ag01", style);
    const observed = await FontOracle.positioned(
      _getSample(run, style),
      21.6,
      "start",
    );
    assert.ok(observed.supported);
    observed.html.forEach((span) => {
      _near(span.baseline, 21.6, 1 / 64, "Fractional alphabetic baseline");
    });
    const samples = CURATED_FONT_INSTANCES.map((instance) => {
      const previewStyle = _getStyle(instance, 32);
      const text =
        instance.fontId === "symbols"
          ? "Hx01↦✓"
          : instance.fontId === "controlSymbols"
            ? "Hx01␍"
            : "Agj 01 23→";
      return _getSample(_getRun(text, previewStyle), previewStyle);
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

PRIMARY.forEach((instance) => {
  [16, 128].forEach((size) => {
    test(
      `${instance.fontId}/${instance.instanceId} ${size}px stock fixture corpus and pre-paint rejections`,
      { timeout: 45000 },
      async () => {
        await _verifyFixtures(instance, size);
      },
    );
  });
});

test("unsupported scripts, unresolved marks, emoji, bidi and shaping fail before presentation", () => {
  PRIMARY.forEach((instance) => {
    const style = _getStyle(instance, 16);
    ["界", "👩‍🔬", "العربية", "q\u0301", "abc\u202E", "α"].forEach((text) => {
      const result = getTextRunFromText({ text, style });
      assert.ok(
        !result.ok,
        `${instance.fontId}/${instance.instanceId} ${JSON.stringify(text)}`,
      );
      assert.ok(
        result.issues.some((issue) => {
          return issue.reason === "unsupported-sequence";
        }),
      );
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
      assert.ok(
        result.issues.some((issue) => {
          return issue.reason === "unsupported-feature";
        }),
      );
    });
  });
});

console.log(
  `Font oracle: ${PRIMARY.length} primary instances, ${FIXTURES.length} unique stock fixture strings, including ${TAB_FIXTURES.length} literal tab runs`,
);

type NativeVertical = Pick<NativeMeasurement, "ascent" | "descent">;
async function _getIndependentVerticals(): Promise<
  ReadonlyMap<string, NativeVertical>
> {
  const styles = CURATED_FONT_INSTANCES.map((instance) => {
    return _getStyle(instance, 10000);
  });
  const runs = styles.map((style) => {
    return _getRun("Hx", style);
  });
  const native = await FontOracle.measure(
    runs.map((run, index) => {
      return _getSample(run, styles[index]!);
    }),
  );
  await _forEachSerial(runs, async (run, index) => {
    await _assertIdentity(index, run, native[index]);
  });
  return new Map<string, NativeVertical>(
    CURATED_FONT_INSTANCES.map((instance, index) => {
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
function _getNativeVerticalFromRun(
  run: TextRun,
  observations: ReadonlyMap<string, NativeVertical>,
): NativeVertical {
  const sources = run.graphemes.length
    ? run.graphemes.map((grapheme) => {
        return grapheme.source;
      })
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
    ascent:
      Math.max(
        ...metrics.map((metric) => {
          return metric.ascent;
        }),
      ) * run.fontSize,
    descent:
      Math.max(
        ...metrics.map((metric) => {
          return metric.descent;
        }),
      ) * run.fontSize,
  };
}
async function _verifyNativeLineBaseline(
  sample: OracleSample,
  baseline: number,
  expected: number,
  context: string,
): Promise<void> {
  const painted = await FontOracle.positioned(sample, baseline, "start");
  _near(
    painted.svg.baseline,
    expected,
    1 / 64,
    `${context} SVG derived baseline`,
  );
  painted.html.forEach((span) => {
    _near(span.baseline, expected, 1 / 64, `${context} HTML derived baseline`);
  });
}
async function _verifyDerivedLineBaselines(
  style: TextStyle,
  text: string,
  observations: ReadonlyMap<string, NativeVertical>,
): Promise<void> {
  const run = _getRun(text, style);
  const sample = _getSample(run, style);
  const [native] = await FontOracle.measure([sample]);
  await _assertIdentity(0, run, native);
  const measured = _getNativeVerticalFromRun(run, observations);
  _near(
    measured.ascent,
    run.ascender,
    1 / 64,
    `${_context(run)} native ascender`,
  );
  _near(
    measured.descent,
    run.descender,
    1 / 64,
    `${_context(run)} native descender`,
  );
  const baseline =
    (style.lineHeight - measured.ascent - measured.descent) / 2 +
    measured.ascent;
  const layout = getTextLayoutFromText({
    text: `${text}\n${text}`,
    style,
    constraints: { width: 100000, maxLines: 2 },
  });
  assert.ok(layout.ok, JSON.stringify(layout));
  assert.equal(layout.value.lines.length, 2);
  await _forEachSerial(layout.value.lines, async (line, index) => {
    const expected = baseline + index * style.lineHeight;
    _near(line.baseline, expected, 1 / 64, `${_context(run)} layout baseline`);
    await _verifyNativeLineBaseline(
      sample,
      line.baseline,
      expected,
      _context(run),
    );
  });
}

test(
  "independent native vertical metrics place all sources on computed line baselines",
  { timeout: 45000 },
  async () => {
    const observations = await _getIndependentVerticals();
    console.log(
      `Native high-size vertical ratios: ${JSON.stringify([...observations])}`,
    );
    const cases = PRIMARY.flatMap((instance) => {
      return [16, 128].flatMap((size) => {
        return ["Ag01", "A↦B␍", "↦", "␍", " "].map((text) => {
          return { style: _getStyle(instance, size), text };
        });
      });
    });
    await _forEachSerial(cases, async ({ style, text }) => {
      await _verifyDerivedLineBaselines(style, text, observations);
    });
    const style = _getStyle(PRIMARY[0]!, 16);
    const badStyle: TextStyle = {
      ...style,
      font: { ...style.font, ascender: style.font.ascender + 100 },
    };
    const badRun = _getRun("Ag01", badStyle);
    const expected = _getNativeVerticalFromRun(badRun, observations);
    assert.throws(() => {
      _near(
        expected.ascent,
        badRun.ascender,
        1 / 64,
        "wrong test-only ascender",
      );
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
