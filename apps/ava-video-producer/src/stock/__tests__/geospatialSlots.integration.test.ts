import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { getTextBoundsFromRun } from "../../textMetrics/getTextBoundsFromRun";
import { getUnionFromBounds } from "../../textMetrics/getUnionFromBounds";
import { makeResolvedVideoThemeFromSource } from "../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import { CuratedFontInstances } from "../../videoTheme/videoFontRegistry/CuratedFontInstances";
import { VideoThemeProvider } from "../../videoTheme/VideoThemeProvider/VideoThemeProvider";
import { getScopedVideoThemeSource } from "../../videoTheme/VideoThemeScope/getScopedVideoThemeSource/getScopedVideoThemeSource";
import { parseStockInput } from "../contracts/parseStockInput/parseStockInput";
import { getStockTextLayoutFromSlot } from "../contracts/stockTextLayout/getStockTextLayoutFromSlot";
import { getTextFitReportFromContent } from "../contracts/stockTextLayout/getTextFitReportFromContent";
import { CoordinateFrameRegistration } from "../presets/CoordinateFrameRegistration/CoordinateFrameRegistration";
import { coordinateFrameRegistrationContract as contract } from "../presets/CoordinateFrameRegistration/CoordinateFrameRegistration.contract";
import {
  DEFAULT_INPUT,
  INVALID_INPUTS,
} from "../presets/CoordinateFrameRegistration/CoordinateFrameRegistration.fixtures";
import { FitText } from "../primitives/FitText/FitText";
import { getFittedStockTextLayout } from "../primitives/FitText/wrapTextToLines";
import { stockContracts } from "../registry/stockContracts";
import { getChartSource } from "./chartSlots.fixtures";
import type {
  TextSlot,
  TextFitReport,
  WrappedTextSlot,
} from "../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../presets/CoordinateFrameRegistration/CoordinateFrameRegistration.schema";

const PRESET = "coordinate-frame-registration";
function _slots(
  input: unknown = DEFAULT_INPUT,
  source = getChartSource(),
): readonly TextSlot[] {
  const capability = stockContracts[PRESET].textLayout;
  assert.ok(
    capability,
    "registration must declare all painted slots without React",
  );
  return capability.getSlots({
    input,
    theme: makeResolvedVideoThemeFromSource(source),
    canvas: { width: 960, height: 600 },
  });
}
function _report(input: unknown = DEFAULT_INPUT, source = getChartSource()) {
  return getTextFitReportFromContent({
    item: PRESET,
    revision: 0,
    slots: _slots(input, source),
  });
}
function _render(input: Input, source = getChartSource(), frame = 150) {
  return renderToStaticMarkup(
    createElement(VideoThemeProvider, {
      source,
      element: "none",
      children: createElement(CoordinateFrameRegistration, {
        input,
        frame,
        accent: "#3caeff",
        id: "registration",
      }),
    }),
  );
}
function _expected(input: Input): string[] {
  return [
    "copy.context",
    "copy.before",
    "copy.after",
    ...(["source", "target"] as const).flatMap((frame) => {
      return [
        `frames.${frame}`,
        `frames.${frame}Unit`,
        `axes.${frame}.minimum`,
        `axes.${frame}.maximum`,
        `axes.${frame}.symbol`,
      ];
    }),
    ...input.landmarks.flatMap((_, index) => {
      return [
        `landmarks.${index}.number`,
        `landmarks.${index}.label`,
        `landmarks.${index}.id`,
        ...(input.showCoordinatePairs
          ? [`landmarks.${index}.sourcePair`, `landmarks.${index}.targetPair`]
          : []),
      ];
    }),
  ];
}

test("registration report and SVG retain every fixture string with stable field identities", () => {
  for (const font of ["arial", "figtreeStudio", "inter", "jetbrainsMono"]) {
    for (const fixture of contract.fixtures) {
      const source = getChartSource(font);
      const report = _report(fixture.input, source);
      assert.equal(
        report.ok,
        true,
        `${font}/${fixture.id}: ${JSON.stringify(report.issues)}`,
      );
      assert.deepEqual(Object.keys(report.layouts), _expected(fixture.input));
      const markup = _render(fixture.input, source);
      if (font !== "arial") {
        _assertPositions(report, markup);
      }
      if (font === "arial") {
        assert.doesNotMatch(markup, /data-text-slot=/);
      } else {
        assert.deepEqual(
          [...markup.matchAll(/<text[^>]*data-text-slot="([^"]+)"/g)]
            .map((match) => {
              return match[1];
            })
            .sort(),
          _expected(fixture.input).sort(),
        );
      }
      assert.equal(
        [...markup.matchAll(/<text\b/g)].length,
        _expected(fixture.input).length,
      );
    }
  }
});

test("registration raw numbers preserve classic unbudgeted role edits while generic checks actual clearances", () => {
  const source = getChartSource("arial");
  const theme = makeResolvedVideoThemeFromSource(source);
  const slot = _slots(DEFAULT_INPUT, source).find((entry) => {
    return entry.slotId === "axes.source.minimum";
  })!;
  assert.equal(
    getStockTextLayoutFromSlot({
      ...slot,
      role: {
        ...theme.semantic.text.graphic.data,
        fontSize: 500,
        fontWeight: 700,
        letterSpacing: 3,
      },
      fontSize: 500,
    }).ok,
    true,
  );
  const generic = _slots().find((entry) => {
    return entry.slotId === "axes.source.minimum";
  })!;
  assert.equal(
    getStockTextLayoutFromSlot({
      ...generic,
      role: { ...generic.role, fontSize: 500 },
      fontSize: 500,
    }).ok,
    false,
  );
});

test("registration structural capability rejects malformed complete input and keeps omitted defaults independent", () => {
  for (const input of INVALID_INPUTS) {
    assert.throws(() => {
      return _slots(input);
    });
  }
  const first = parseStockInput({ preset: PRESET });
  first.landmarks[0].label = "Changed";
  assert.equal(
    parseStockInput({ preset: PRESET }).landmarks[0].label,
    DEFAULT_INPUT.landmarks[0].label,
  );
});

test("wrapped slot actual bounds include later line ink and checked drawing uses the same rectangle", () => {
  const slot = _slots().find((entry) => {
    return entry.slotId === "copy.context";
  })!;
  assert.ok(slot.policy !== "single-line");
  const invalid = {
    ...slot,
    text: "One two three four five six seven",
    width: 70,
    maxLines: 6,
    availableBounds: { x: 40, y: 0, width: 70, height: 35 },
  };
  const result = getStockTextLayoutFromSlot(invalid);
  assert.equal(result.ok, false);
  if (!result.ok) {
    assert.ok(
      result.issues.some((issue) => {
        return (
          issue.reason === "height-overflow" &&
          issue.field === "availableBounds"
        );
      }),
    );
  }
});

test("fixed-size registration number passes Figtree and fails JetBrains at the same real boundary", () => {
  const grow = (font: string) => {
    return getScopedVideoThemeSource({
      outer: getChartSource(font),
      inner: {
        patches: [
          {
            fontSizes: { registrationNumber: "1rem" },
            other: {
              video: {
                atomic: { letterSpacing: { registrationTracking: 0.45 } },
                semantic: {
                  text: {
                    graphic: {
                      data: {
                        size: "$fontSizes.registrationNumber",
                        letterSpacing:
                          "$atomic.letterSpacing.registrationTracking",
                      },
                    },
                  },
                },
              },
            },
          },
        ],
      },
    });
  };
  const figtree = grow("figtreeStudio");
  const mono = grow("jetbrainsMono");
  assert.equal(
    _report(DEFAULT_INPUT, figtree).ok,
    true,
    JSON.stringify(_report(DEFAULT_INPUT, figtree).issues),
  );
  const report = _report(DEFAULT_INPUT, mono);
  assert.equal(report.ok, false);
  assert.ok(
    report.issues.some((issue) => {
      return (
        issue.slotId === "landmarks.0.number" &&
        issue.reason === "word-overflow" &&
        issue.availableWidth === 26
      );
    }),
  );
  assert.doesNotThrow(() => {
    return parseStockInput({
      preset: PRESET,
      rawInput: DEFAULT_INPUT,
      theme: makeResolvedVideoThemeFromSource(figtree),
    });
  });
  assert.throws(() => {
    return parseStockInput({
      preset: PRESET,
      rawInput: DEFAULT_INPUT,
      theme: makeResolvedVideoThemeFromSource(mono),
    });
  }, /landmarks.0.number: word-overflow/);
  assert.throws(() => {
    return _render(DEFAULT_INPUT, mono);
  }, /landmarks.0.number/);
});

function _wrappedSlot(): WrappedTextSlot & { fontSize: 16 } {
  const base = _slots().find((entry) => {
    return entry.slotId === "copy.context";
  })!;
  return {
    ...base,
    policy: "wrap",
    text: "One two three four five six",
    fontSize: 16,
    width: 85,
    maxLines: 6,
    x: 400,
    y: 200,
    anchor: "end",
    availableBounds: { x: 0, y: 0, width: 960, height: 600 },
    normalizeWhitespace: true,
    breakLongWords: true,
  };
}
function _fitOptions(slot: WrappedTextSlot & { fontSize: 16 }) {
  return {
    text: slot.text,
    role: slot.role,
    fontSize: slot.fontSize,
    width: slot.width,
    maxLines: slot.maxLines,
    x: slot.x,
    y: slot.y,
    anchor: slot.anchor,
    normalizeWhitespace: slot.normalizeWhitespace,
    breakLongWords: slot.breakLongWords,
    slotContext: { ...slot, checked: true as const },
  };
}

test("full wrapped contexts reject stale source geometry and role while identity-only contexts retain compatibility", () => {
  const slot = _wrappedSlot();
  const options = _fitOptions(slot);
  for (const stale of [
    { text: "Changed" },
    { x: 401 },
    { y: 201 },
    { width: 86 },
    { fontSize: 18 as const },
    { maxLines: 5 },
    { anchor: "middle" as const },
    { normalizeWhitespace: false },
    { breakLongWords: false },
    { role: { ...slot.role, letterSpacing: 0.03 } },
    { role: { ...slot.role, textTransform: "uppercase" as const } },
    { role: { ...slot.role, fontVariantNumeric: "tabular-nums" as const } },
  ]) {
    assert.throws(() => {
      return getFittedStockTextLayout({ ...options, ...stale });
    }, /copy.context: invalid-input slotContext/);
  }
  assert.doesNotThrow(() => {
    return getFittedStockTextLayout({
      ...options,
      role: Object.fromEntries(
        Object.entries(slot.role).reverse(),
      ) as typeof slot.role,
    });
  });
  assert.doesNotThrow(() => {
    return getFittedStockTextLayout({
      ...options,
      text: "Changed",
      slotContext: {
        item: slot.item,
        slotId: slot.slotId,
        fieldPath: slot.fieldPath,
        tokenPath: slot.tokenPath,
      },
    });
  });
});

test("all wrapped lines retain their first-baseline placement anchor and round-stroke clearance", () => {
  const original = _wrappedSlot();
  const slot = { ...original, role: { ...original.role, strokeWidth: 2 } };
  const measured = getStockTextLayoutFromSlot(slot);
  assert.ok(measured.ok && measured.value.profile === "generic");
  const layout = measured.value.layout;
  assert.ok(layout.lines.length > 1);
  const first = layout.lines[0].baseline;
  const expected = getUnionFromBounds(
    layout.lines.map((line) => {
      const bound = getTextBoundsFromRun({
        run: line.run,
        anchor: "end",
        baseline: slot.y + line.baseline - first,
      });
      return {
        ...bound,
        xMin: bound.xMin + slot.x - 1,
        xMax: bound.xMax + slot.x + 1,
        yMin: bound.yMin - 1,
        yMax: bound.yMax + 1,
        width: bound.width + 2,
        height: bound.height + 2,
      };
    }),
  )!;
  const bad = {
    ...slot,
    availableBounds: {
      x: expected.xMin,
      y: expected.yMin,
      width: expected.width,
      height: expected.height - 0.015625,
    },
  };
  const rejected = getStockTextLayoutFromSlot(bad);
  assert.ok(!rejected.ok);
  assert.equal(rejected.issues[0].reason, "height-overflow");
  assert.equal(rejected.issues[0].requiredLines, layout.lines.length);
  assert.deepEqual(rejected.issues[0].requiredBounds, expected);
  assert.throws(() => {
    return getFittedStockTextLayout(_fitOptions(bad));
  }, /copy.context: height-overflow/);
  const exact = {
    ...slot,
    availableBounds: {
      x: expected.xMin,
      y: expected.yMin,
      width: expected.width,
      height: expected.height,
    },
  };
  assert.equal(getStockTextLayoutFromSlot(exact).ok, true);
  const markup = renderToStaticMarkup(
    createElement(VideoThemeProvider, {
      source: getChartSource(),
      element: "none",
      children: createElement(FitText, {
        ..._fitOptions({ ...exact, role: original.role }),
      }),
    }),
  );
  assert.deepEqual(
    [
      ...new Set(
        [...markup.matchAll(/<tspan[^>]* y="([^"]+)"/g)].map((match) => {
          return Number(match[1]);
        }),
      ),
    ],
    layout.lines.map((line) => {
      return slot.y + line.baseline - first;
    }),
  );
});

test("registration scoped casing and whitespace preserve original source and measured SVG line positions", () => {
  const source = getScopedVideoThemeSource({
    outer: getChartSource(),
    inner: {
      patches: [
        {
          other: {
            video: {
              semantic: {
                text: { graphic: { data: { transform: "uppercase" } } },
              },
            },
          },
        },
      ],
    },
  });
  const input = {
    ...DEFAULT_INPUT,
    copy: { ...DEFAULT_INPUT.copy, context: "e\u0301ß\t mixed\nCase" },
  };
  const report = _report(input, source);
  assert.equal(report.ok, true, JSON.stringify(report.issues));
  const measured = report.layouts["copy.context"];
  assert.ok(measured.profile === "generic");
  assert.equal(measured.slot.text, input.copy.context);
  assert.equal(
    measured.layout.lines
      .map((line) => {
        return line.text;
      })
      .join(" "),
    "ÉSS MIXED CASE",
  );
  const markup = _render(input, source, 40);
  assert.match(markup, /aria-label="éß\t mixed\nCase"/);
  assert.match(markup, /data-text-slot="copy.context"/);
  assert.equal(
    _render(input, source, 40).match(
      /data-text-slot="copy.context"[^>]*>(.*?)<\/text>/s,
    )?.[1],
    _render(input, source, 150).match(
      /data-text-slot="copy.context"[^>]*>(.*?)<\/text>/s,
    )?.[1],
  );
});

test("rough registration neighbors fail explicitly while the classic sketch remains accepted", () => {
  const rough = (font: string) => {
    return getScopedVideoThemeSource({
      outer: getChartSource(font),
      inner: {
        patches: [
          {
            other: {
              video: {
                semantic: { sketch: { shape: "$sketch.profile.rough" } },
              },
            },
          },
        ],
      },
    });
  };
  const report = _report(DEFAULT_INPUT, rough("figtreeStudio"));
  assert.equal(report.ok, false);
  assert.ok(
    report.issues.some((issue) => {
      return (
        issue.slotId === "frames.sourceUnit" &&
        issue.reason === "unsupported-geometry" &&
        issue.field === "sketch.shape"
      );
    }),
  );
  assert.equal(_report(DEFAULT_INPUT, rough("arial")).ok, true);
  assert.doesNotThrow(() => {
    return _render(DEFAULT_INPUT, rough("arial"));
  });
});

test("a stationary target ring that reaches ledger ink fails at its authored landmark slot", () => {
  const input = {
    ...DEFAULT_INPUT,
    transform: { scaleX: 1, scaleY: 1, offsetX: 0, offsetY: 0 },
    landmarks: [
      ...DEFAULT_INPUT.landmarks,
      { id: "d", label: "Wide label", x: 75, y: 100 },
    ],
  };
  assert.equal(contract.inputSchema.safeParse(input).success, true);
  const report = _report(input);
  assert.equal(report.ok, false);
  assert.ok(
    report.issues.some((issue) => {
      return (
        issue.slotId === "landmarks.3.label" &&
        issue.reason === "height-overflow" &&
        issue.fieldPath.join(".") === "landmarks.3.label"
      );
    }),
  );
  assert.throws(() => {
    return _render(input);
  }, /landmarks.3.label: height-overflow/);
  assert.equal(_report(input, getChartSource("arial")).ok, true);
});

test("registration standalone and structural schemas preserve exact semantic rejection paths", () => {
  const capability = stockContracts[PRESET].textLayout!;
  for (const input of [
    {
      ...DEFAULT_INPUT,
      landmarks: [DEFAULT_INPUT.landmarks[0], DEFAULT_INPUT.landmarks[0]],
    },
    {
      ...DEFAULT_INPUT,
      frames: { ...DEFAULT_INPUT.frames, target: DEFAULT_INPUT.frames.source },
    },
    {
      ...DEFAULT_INPUT,
      transform: { ...DEFAULT_INPUT.transform, scaleY: 1, offsetY: 50 },
    },
  ]) {
    const standalone = contract.inputSchema.safeParse(input);
    const structural = capability.structuralSchema.safeParse(input);
    assert.ok(!standalone.success && !structural.success);
    assert.deepEqual(structural.error.issues, standalone.error.issues);
  }
});

test("unsupported authored source and unsupported curated line height fail at precise declared data slots", () => {
  const input = {
    ...DEFAULT_INPUT,
    landmarks: DEFAULT_INPUT.landmarks.map((point, index) => {
      return index === 0 ? { ...point, id: "界".repeat(12) } : point;
    }),
  };
  assert.equal(_report(input, getChartSource("arial")).ok, true);
  const report = _report(input);
  assert.equal(report.ok, false);
  assert.ok(
    report.issues.some((issue) => {
      return (
        issue.slotId === "landmarks.0.id" &&
        issue.fieldPath.join(".") === "landmarks.0.id" &&
        issue.fontId === "figtreeStudio"
      );
    }),
  );
  const style = _report(DEFAULT_INPUT, getChartSource("jetbrainsMono", 1.3));
  assert.equal(style.ok, false);
  assert.ok(
    style.issues.some((issue) => {
      return issue.slotId === "copy.context";
    }),
  );
});

test("the full themed travel envelope rejects ledger regions crossed by conservative swept bounds", () => {
  const input = {
    ...DEFAULT_INPUT,
    landmarks: [
      { id: "a", label: "Ledger A", x: 10, y: 25 },
      { id: "b", label: "Ledger B", x: 20, y: 25 },
    ],
    transform: { scaleX: 1, scaleY: 2, offsetX: 0, offsetY: 50 },
  };
  const source = getScopedVideoThemeSource({
    outer: getChartSource(),
    inner: {
      patches: [
        {
          other: {
            video: {
              semantic: {
                motion: {
                  easingProfile: "authored",
                  travel: { easing: [0.25, 0, 0.75, 2] },
                },
              },
            },
          },
        },
      ],
    },
  });
  assert.equal(contract.inputSchema.safeParse(input).success, true);
  assert.equal(_report(input).ok, true);
  const report = _report(input, source);
  assert.equal(report.ok, false);
  assert.ok(
    report.issues.some((issue) => {
      return (
        issue.slotId === "landmarks.0.label" &&
        issue.field === "availableBounds"
      );
    }),
  );
  assert.throws(() => {
    return _render(input, source);
  }, /landmarks.0/);
  assert.equal(
    _report(
      input,
      getScopedVideoThemeSource({
        outer: getChartSource("arial"),
        inner: {
          patches: [
            {
              other: {
                video: {
                  semantic: {
                    motion: {
                      easingProfile: "authored",
                      travel: { easing: [0.25, 0, 0.75, 2] },
                    },
                  },
                },
              },
            },
          ],
        },
      }),
    ).ok,
    true,
  );
});

function _assertPositions(report: TextFitReport, markup: string): void {
  for (const [id, measured] of Object.entries(report.layouts)) {
    assert.ok(measured.profile === "generic");
    const text = markup.match(
      new RegExp(
        `<text[^>]*data-text-slot="${id.replaceAll(".", "\\.")}"[^>]*>(.*?)</text>`,
        "s",
      ),
    );
    assert.ok(text, id);
    const spans = [
      ...text[1].matchAll(
        /<tspan x="([^"]+)" y="([^"]+)"[^>]*>(.*?)<\/tspan>/g,
      ),
    ].map((match) => {
      return [Number(match[1]), Number(match[2]), match[3]];
    });
    const first = measured.layout.lines[0]?.baseline ?? 0;
    const expected = measured.layout.lines.flatMap((line) => {
      const offset =
        measured.slot.anchor === "middle"
          ? line.run.advance / 2
          : measured.slot.anchor === "end"
            ? line.run.advance
            : 0;
      return line.run.graphemes.map((glyph) => {
        return [
          measured.slot.x - offset + glyph.x,
          measured.slot.y + line.baseline - first,
          glyph.text,
        ];
      });
    });
    assert.deepEqual(spans, expected, id);
    _assertSources(text[1], measured);
  }
}

test("full classic preflight retains historically valid very large raw-role edits", () => {
  const source = getScopedVideoThemeSource({
    outer: getChartSource("arial"),
    inner: {
      patches: [
        {
          fontSizes: { registrationHuge: "31.25rem" },
          other: {
            video: {
              atomic: {
                fontWeight: { registrationHeavy: 700 },
                letterSpacing: { registrationWide: 3 },
              },
              semantic: {
                text: {
                  graphic: {
                    data: {
                      size: "$fontSizes.registrationHuge",
                      weight: "$atomic.fontWeight.registrationHeavy",
                      letterSpacing: "$atomic.letterSpacing.registrationWide",
                    },
                  },
                },
              },
            },
          },
        },
      ],
    },
  });
  assert.equal(_report(DEFAULT_INPUT, source).ok, true);
  assert.doesNotThrow(() => {
    return parseStockInput({
      preset: PRESET,
      rawInput: DEFAULT_INPUT,
      theme: makeResolvedVideoThemeFromSource(source),
    });
  });
  assert.doesNotThrow(() => {
    return _render(DEFAULT_INPUT, source);
  });
});

test("wrapped generic mixed-neighbor failures retain the related source identity and classic ignores the guard", () => {
  const slot = _wrappedSlot();
  const neighbor = {
    item: PRESET,
    slotId: "legacy.neighbor",
    fieldPath: ["copy", "before"],
    tokenPath: "text.graphic.data",
  };
  const guarded = {
    ...slot,
    unsupportedGeometry: "legacy-neighbor" as const,
    unsupportedNeighbors: [neighbor],
  };
  const result = getStockTextLayoutFromSlot(guarded);
  assert.ok(!result.ok);
  assert.equal(result.issues[0].reason, "unsupported-geometry");
  assert.deepEqual(result.issues[0].relatedSlots, [neighbor]);
  assert.equal(
    getStockTextLayoutFromSlot({
      ...guarded,
      role: makeResolvedVideoThemeFromSource(getChartSource("arial")).semantic
        .text.graphic.data,
      availableBounds: { x: 0, y: 0, width: 1, height: 1 },
    }).ok,
    true,
  );
});

function _assertSources(
  markup: string,
  measured: TextFitReport["layouts"][string],
): void {
  assert.ok(measured.profile === "generic");
  const sources = [
    ...markup.matchAll(
      /<tspan[^>]*font-family="([^"]+)" font-weight="([^"]+)" letter-spacing="([^"]+)"/g,
    ),
  ].map((match) => {
    return [
      match[1]
        .replaceAll("&quot;", '"')
        .replaceAll("&#x27;", "'")
        .replaceAll("&amp;", "&"),
      Number(match[2]),
      Number(match[3]),
    ];
  });
  const expected = measured.layout.lines.flatMap((line) => {
    return line.run.graphemes.map((glyph) => {
      return [
        CuratedFontInstances.getFontFamilyFromTextSource(glyph.source),
        glyph.source.weight,
        0,
      ];
    });
  });
  assert.deepEqual(sources, expected, measured.slot.slotId);
}
