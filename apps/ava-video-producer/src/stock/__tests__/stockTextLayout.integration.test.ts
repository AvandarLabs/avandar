/** Shared stock preflight and SVG drawing use the same measured labels. */
import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { getTextPresentationFromRun } from "../../textMetrics/theme/getTextPresentationFromRun";
import { makeResolvedVideoThemeFromSource } from "../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import { DEFAULT_VIDEO_THEME_SOURCE } from "../../videoTheme/makeVideoThemeLibraryFromDocuments/makeVideoThemeLibraryFromDocuments";
import { VideoThemeProvider } from "../../videoTheme/VideoThemeProvider/VideoThemeProvider";
import { getScopedVideoThemeSource } from "../../videoTheme/VideoThemeScope/getScopedVideoThemeSource/getScopedVideoThemeSource";
import { getTextFitReportFromContent } from "../contracts/stockTextLayout/getTextFitReportFromContent";
import { FitText } from "../primitives/FitText/FitText";
import {
  getFittedStockTextLayout,
  wrapTextToLines,
} from "../primitives/FitText/wrapTextToLines";
import { LabelSlots } from "../primitives/LabelSlots/LabelSlots";
import type { TextLayout } from "../../textMetrics/textMetrics.types";
import type {
  TextSlot,
  WrappedTextSlot,
} from "../contracts/stockTextLayout/stockTextLayout.types";

function _source(
  fontId: "figtreeStudio" | "inter" | "jetbrainsMono" = "figtreeStudio",
  numeric: "normal" | "tabular-nums" = "normal",
) {
  return getScopedVideoThemeSource({
    outer: DEFAULT_VIDEO_THEME_SOURCE,
    inner: {
      patches: [
        {
          lineHeights: { md: "2" },
          other: {
            video: {
              atomic: {
                fontFamily: { primary: fontId },
                fontWeight: { custom: 700 },
                letterSpacing: { custom: 0.02 },
              },
              semantic: {
                text: {
                  graphic: {
                    data: {
                      family: "$atomic.fontFamily.primary",
                      weight: "$atomic.fontWeight.custom",
                      numeric,
                      letterSpacing: "$atomic.letterSpacing.custom",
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
}

test("Figtree fits narrow authored copy at its measured fixed size", () => {
  const source = _source();
  assert.equal(
    makeResolvedVideoThemeFromSource(source).semantic.text.graphic.data.fontId,
    "figtreeStudio",
  );
  const markup = renderToStaticMarkup(
    createElement(VideoThemeProvider, {
      source,
      element: "none",
      children: createElement(FitText, {
        text: "iiiiiiii",
        width: 40,
        fontSize: 14,
        maxLines: 1,
        x: 20,
        y: 30,
      }),
    }),
  );
  assert.match(markup, /font-family:&#x27;Avandar Grove&#x27;/);
  assert.match(markup, /letter-spacing="0"/);
});

test("duplicate declared slot ids fail instead of silently replacing geometry", () => {
  const slot = _slot();
  const report = getTextFitReportFromContent({
    item: slot.item,
    revision: 1,
    slots: [slot, { ...slot, text: "other" }],
  });
  assert.equal(report.ok, false);
  assert.equal(report.issues[0].reason, "invalid-input");
  assert.equal(report.issues[0].field, "slotId");
});

function _slot(extra: Partial<WrappedTextSlot> = {}): WrappedTextSlot {
  return {
    item: "fixture",
    slotId: "row.0.label",
    fieldPath: ["rows", 0, "label"],
    tokenPath: "text.graphic.data",
    role: makeResolvedVideoThemeFromSource(_source()).semantic.text.graphic
      .data,
    text: "iiiiiiii",
    width: 40,
    fontSize: 14,
    maxLines: 1,
    x: 20,
    y: 30,
    ...extra,
  };
}

test("the same slot passes Figtree and reports JetBrains word width with its identity", () => {
  const slot = _slot();
  const narrow = getTextFitReportFromContent({
    item: slot.item,
    revision: "edit-7",
    slots: [slot],
  });
  const monoRole = makeResolvedVideoThemeFromSource(_source("jetbrainsMono"))
    .semantic.text.graphic.data;
  const wide = getTextFitReportFromContent({
    item: slot.item,
    revision: "edit-7",
    slots: [{ ...slot, role: { ...monoRole, lineHeight: 1.5 } }],
  });
  assert.equal(narrow.ok, true);
  assert.equal(narrow.revision, "edit-7");
  assert.equal(wide.ok, false);
  const issue = wide.issues.find((entry) => {
    return entry.reason === "word-overflow";
  });
  assert.ok(issue);
  assert.equal(issue.slotId, slot.slotId);
  assert.deepEqual(issue.fieldPath, ["rows", 0, "label"]);
  assert.equal(issue.tokenPath, "text.graphic.data");
  assert.equal(issue.fontId, "jetbrainsMono");
  assert.equal(issue.availableWidth, 40);
  assert.ok((issue.requiredWidth ?? 0) > 40);
  assert.throws(() => {
    return renderToStaticMarkup(
      createElement(VideoThemeProvider, {
        source: _source("jetbrainsMono"),
        element: "none",
        children: createElement(FitText, {
          ...slot,
          fontSize: 14,
          slotContext: slot,
        }),
      }),
    );
  }, /fixture\/row.0.label: word-overflow/);
});

test("report and fitted adapter retain identical wrapped lines and original NFC ranges", () => {
  const slot = _slot({
    text: " e\u0301e\u0301e\u0301 \nB\tC ",
    width: 18,
    maxLines: 8,
    normalizeWhitespace: true,
    breakLongWords: true,
  });
  const report = getTextFitReportFromContent({
    item: slot.item,
    revision: 4,
    slots: [slot],
  });
  assert.equal(report.ok, true);
  const fitted = getFittedStockTextLayout({
    ...slot,
    fontSize: 14,
    slotContext: slot,
  });
  const declared = report.layouts[slot.slotId];
  assert.equal(declared.slot.slotId, fitted.slot.slotId);
  assert.deepEqual(declared.slot.fieldPath, fitted.slot.fieldPath);
  assert.ok(declared.profile === "generic" && fitted.profile === "generic");
  assert.deepEqual(declared.layout, fitted.layout);
  assert.equal(fitted.profile, "generic");
  if (fitted.profile !== "generic") {
    return;
  }
  assert.deepEqual(_getRangesFromLayout(fitted.layout, "é"), [
    [1, 3],
    [3, 5],
    [5, 7],
  ]);
  assert.equal(fitted.layout.originalText, slot.text);
  assert.deepEqual(
    wrapTextToLines({ ...slot, fontSize: 14 }),
    fitted.layout.lines.map((line) => {
      return line.text;
    }),
  );
});

test("generic SVG spans use measured anchor offsets and authored first baselines", () => {
  const slot = _slot({
    text: "one two three",
    width: 42,
    maxLines: 3,
    anchor: "middle",
  });
  const report = getTextFitReportFromContent({
    item: slot.item,
    revision: 2,
    slots: [slot],
  });
  assert.equal(report.ok, true);
  const fitted = report.layouts[slot.slotId];
  assert.equal(fitted.profile, "generic");
  if (fitted.profile !== "generic") {
    return;
  }
  const markup = _renderFit(slot);
  const spans = [
    ...markup.matchAll(/<tspan x="([^"]+)" y="([^"]+)"[^>]*>(.*?)<\/tspan>/g),
  ];
  const expected = fitted.layout.lines.flatMap((line) => {
    return line.run.graphemes.map((grapheme) => {
      return [
        slot.x - line.run.advance / 2 + grapheme.x,
        slot.y + line.baseline - fitted.layout.lines[0].baseline,
        grapheme.text,
      ];
    });
  });
  assert.deepEqual(
    spans.map((match) => {
      return [Number(match[1]), Number(match[2]), match[3]];
    }),
    expected,
  );
  assert.ok(markup.includes('aria-label="one two three"'));
  assert.match(markup, /font-kerning:none/);
  assert.match(markup, /font-variant-ligatures:none/);
  assert.equal(
    (markup.match(/letter-spacing="0"/g) ?? []).length,
    spans.length,
  );
});

test("generic literal tabs retain explicit measured stops in SVG", () => {
  const slot = _slot({ text: "A\tB", width: 100 });
  const fitted = getFittedStockTextLayout({ ...slot, fontSize: 14 });
  assert.equal(fitted.profile, "generic");
  if (fitted.profile !== "generic") {
    return;
  }
  const presentation = getTextPresentationFromRun({
    style: fitted.style,
    run: fitted.layout.lines[0].run,
  });
  assert.equal(presentation.profile, "generic");
  if (presentation.profile !== "generic") {
    return;
  }
  const markup = renderToStaticMarkup(
    createElement(VideoThemeProvider, {
      source: _source(),
      element: "none",
      children: createElement(FitText, { ...slot, fontSize: 14 }),
    }),
  );
  assert.ok(markup.includes(`x="${slot.x + presentation.spans[2].x}" y="30"`));
  assert.equal(fitted.layout.lines[0].run.graphemes[1].text, "\t");
});

test("generic label slots preserve complete authored aria copy after normalization", () => {
  const text = " e\u0301e\u0301e\u0301 \nB\tC ";
  const markup = renderToStaticMarkup(
    createElement(VideoThemeProvider, {
      source: _source(),
      element: "none",
      children: createElement(LabelSlots, {
        labels: [[text, 20, 30, 18, 14, 8]],
      }),
    }),
  );
  assert.ok(markup.includes(`aria-label="${text}"`));
  assert.equal((markup.match(/>é<\/tspan>/g) ?? []).length, 3);
  assert.match(markup, /font-size:14px/);
});

test("generic coverage issues preserve authored codepoint and source ranges", () => {
  const slot = _slot({ text: "A界" });
  const report = getTextFitReportFromContent({
    item: slot.item,
    revision: 3,
    slots: [slot],
  });
  assert.equal(report.ok, false);
  const issue = report.issues.find((entry) => {
    return entry.reason === "unsupported-sequence";
  });
  assert.ok(issue);
  assert.equal(issue.codepoint, "界".codePointAt(0));
  assert.equal(issue.start, 1);
  assert.equal(issue.end, 2);
  assert.equal(issue.slotId, slot.slotId);
});

test("empty declared slots explicitly produce a successful text-free revision", () => {
  assert.deepEqual(
    getTextFitReportFromContent({ item: "text-free", revision: 7, slots: [] }),
    { item: "text-free", revision: 7, ok: true, layouts: {}, issues: [] },
  );
});

test("label slot failures retain a producer's stable field identity", () => {
  const slot = _slot({ text: "界" });
  assert.throws(() => {
    return renderToStaticMarkup(
      createElement(VideoThemeProvider, {
        source: _source(),
        element: "none",
        children: createElement(LabelSlots, {
          labels: [[slot.text, 20, 30, 40, 14, 1]],
          slotContexts: [slot],
        }),
      }),
    );
  }, /fixture\/row.0.label: unsupported-sequence/);
});

test("normal and tabular SVG spans preserve primary and fallback source weights", () => {
  (["normal", "tabular-nums"] as const).forEach((numeric) => {
    const source = _source("figtreeStudio", numeric);
    const role =
      makeResolvedVideoThemeFromSource(source).semantic.text.graphic.data;
    const slot = _slot({ role, text: "1→✓", width: 100 });
    const report = getTextFitReportFromContent({
      item: slot.item,
      revision: 8,
      slots: [slot],
    });
    assert.equal(report.ok, true);
    const fitted = report.layouts[slot.slotId];
    assert.equal(fitted.profile, "generic");
    if (fitted.profile !== "generic") {
      return;
    }
    const run = fitted.layout.lines[0].run;
    assert.equal(run.figures, numeric === "normal" ? "normal" : "tabular");
    assert.equal(run.graphemes[0].source.weight, 700);
    assert.equal(run.graphemes[2].source.weight, 400);
    assert.notEqual(run.graphemes[2].source.fontId, "figtreeStudio");
    const presentation = getTextPresentationFromRun({
      style: fitted.style,
      run,
    });
    assert.equal(presentation.profile, "generic");
    if (presentation.profile !== "generic") {
      return;
    }
    const markup = _renderFit(slot, source);
    presentation.spans.forEach((span) => {
      const escapedFamily = span.fontFamily.replaceAll("'", "&#x27;");
      assert.ok(
        markup.includes(
          `font-family="${escapedFamily}" font-weight="${span.fontWeight}" letter-spacing="0"`,
        ),
      );
    });
    assert.ok(markup.includes(`font-variant-numeric:${numeric}`));
  });
});

test("generic fitted slots retain classic size and line-limit validation messages", () => {
  const role = _slot().role;
  const invalid = [
    {
      fontSize: 13,
      width: 40,
      maxLines: 1,
      message: "Unsupported fixed text size.",
    },
    {
      fontSize: 14,
      width: NaN,
      maxLines: 1,
      message:
        "Text bounds need a positive finite width and one to eight lines.",
    },
    {
      fontSize: 14,
      width: 40,
      maxLines: 9,
      message:
        "Text bounds need a positive finite width and one to eight lines.",
    },
  ];
  invalid.forEach(({ message, ...bounds }) => {
    assert.throws(
      () => {
        return wrapTextToLines({
          ...bounds,
          role,
          text: "ok",
          fontSize: bounds.fontSize as 14,
        });
      },
      { message },
    );
  });
});

test("classic overflow reports retain conservative required widths and exact errors", () => {
  const role = makeResolvedVideoThemeFromSource(DEFAULT_VIDEO_THEME_SOURCE)
    .semantic.text.graphic.data;
  const slot = _slot({ role, text: "WW", width: 20 });
  const report = getTextFitReportFromContent({
    item: slot.item,
    revision: 9,
    slots: [slot],
  });
  assert.equal(report.ok, false);
  assert.equal(report.issues[0].reason, "word-overflow");
  assert.equal(report.issues[0].requiredWidth, 28);
  assert.equal(report.issues[0].availableWidth, 20);
  assert.equal(
    report.issues[0].message,
    "An unbreakable word cannot fit within the declared width.",
  );
});

test("classic line overflow reports preserve the measured line requirement", () => {
  const role = makeResolvedVideoThemeFromSource(DEFAULT_VIDEO_THEME_SOURCE)
    .semantic.text.graphic.data;
  const slot = _slot({ role, text: "one two", width: 32 });
  const report = getTextFitReportFromContent({
    item: slot.item,
    revision: 10,
    slots: [slot],
  });
  assert.equal(report.ok, false);
  assert.equal(report.issues[0].reason, "line-overflow");
  assert.equal(report.issues[0].requiredLines, 2);
  assert.equal(report.issues[0].requiredHeight, 36.4);
});

test("nonfinite authored baselines fail before geometry can reach SVG", () => {
  const slot = _slot({ y: NaN });
  const report = getTextFitReportFromContent({
    item: slot.item,
    revision: 11,
    slots: [slot],
  });
  assert.equal(report.ok, false);
  assert.equal(report.issues[0].reason, "invalid-input");
  assert.equal(report.issues[0].field, "y");
});

test("single-line classic slots accept authored sizes outside fitted steps", () => {
  const role = makeResolvedVideoThemeFromSource(DEFAULT_VIDEO_THEME_SOURCE)
    .semantic.text.graphic.data;
  const widths = [
    [22, 35],
    [26, 41],
    [33, 52],
  ];
  widths.forEach(([fontSize, requiredWidth]) => {
    const slot = _singleSlot(fontSize, role);
    const passing = getTextFitReportFromContent({
      item: slot.item,
      revision: 12,
      slots: [{ ...slot, width: requiredWidth }],
    });
    const failing = getTextFitReportFromContent({
      item: slot.item,
      revision: 12,
      slots: [{ ...slot, width: requiredWidth - 1 }],
    });
    assert.equal(passing.ok, true);
    assert.equal(passing.layouts[slot.slotId].width, requiredWidth);
    assert.equal(failing.ok, false);
    assert.equal(failing.issues[0].requiredWidth, requiredWidth);
  });
});

test("single-line classic Courier budgets use the actual role instead of a mono guess", () => {
  const base = makeResolvedVideoThemeFromSource(DEFAULT_VIDEO_THEME_SOURCE)
    .semantic.text.graphic.data;
  const courier = _singleSlot(22, {
    ...base,
    fontId: "courier",
    fontFamily: "Courier New",
  });
  const system = _singleSlot(22, {
    ...base,
    fontId: "systemMono",
    fontFamily: "monospace",
  });
  const report = getTextFitReportFromContent({
    item: courier.item,
    revision: 13,
    slots: [{ ...courier, width: 41 }],
  });
  assert.equal(report.ok, false);
  assert.equal(report.issues[0].requiredWidth, 42);
  assert.equal(
    getTextFitReportFromContent({
      item: system.item,
      revision: 13,
      slots: [{ ...system, width: 35 }],
    }).ok,
    true,
  );
});

test("generic single-line slots retain full measured runs without wrapping or shrinking", () => {
  [22, 26, 33].forEach((fontSize) => {
    const slot = _singleSlot(fontSize, _slot().role);
    const passing = getTextFitReportFromContent({
      item: slot.item,
      revision: 14,
      slots: [slot],
    });
    assert.equal(passing.ok, true);
    const measured = passing.layouts[slot.slotId];
    assert.equal(measured.profile, "generic");
    if (measured.profile !== "generic") {
      return;
    }
    assert.equal(measured.layout.fontSize, fontSize);
    assert.equal(measured.layout.lines.length, 1);
    const failing = getTextFitReportFromContent({
      item: slot.item,
      revision: 14,
      slots: [{ ...slot, width: measured.layout.width - 1 }],
    });
    assert.equal(failing.ok, false);
    assert.equal(failing.issues[0].requiredWidth, measured.layout.width);
    assert.equal(failing.issues[0].reason, "word-overflow");
  });
});

test("single-line slots reject authored paragraph breaks in both profiles", () => {
  const classic = makeResolvedVideoThemeFromSource(DEFAULT_VIDEO_THEME_SOURCE)
    .semantic.text.graphic.data;
  [classic, _slot().role].forEach((role) => {
    const slot = _singleSlot(22, role);
    const report = getTextFitReportFromContent({
      item: slot.item,
      revision: 15,
      slots: [{ ...slot, text: "W\ni" }],
    });
    assert.equal(report.ok, false);
    assert.equal(report.issues[0].reason, "invalid-input");
    assert.equal(report.issues[0].field, "single-line");
  });
});

function _singleSlot(fontSize: number, role: TextSlot["role"]) {
  return {
    item: "fixture",
    slotId: "heading",
    fieldPath: ["heading"],
    tokenPath: "text.graphic.data",
    role,
    text: "W i",
    width: 200,
    fontSize,
    x: 10,
    y: 40,
    policy: "single-line" as const,
  };
}

function _renderFit(slot: WrappedTextSlot, source = _source()): string {
  return renderToStaticMarkup(
    createElement(VideoThemeProvider, {
      source,
      element: "none",
      children: createElement(FitText, {
        ...slot,
        fontSize: 14,
        slotContext: slot,
      }),
    }),
  );
}

function _getRangesFromLayout(
  layout: Readonly<TextLayout>,
  text: string,
): number[][] {
  return layout.lines.flatMap((line) => {
    return line.run.graphemes
      .filter((grapheme) => {
        return grapheme.text === text;
      })
      .map(({ start, end }) => {
        return [start, end];
      });
  });
}

test("generic end anchors shift the complete measured run before placing spans", () => {
  const slot = _slot({ text: "W i", width: 100, anchor: "end" });
  const fitted = getFittedStockTextLayout({ ...slot, fontSize: 14 });
  assert.ok(fitted.profile === "generic");
  const markup = _renderFit(slot);
  const firstPosition = markup.match(/<tspan x="([^"]+)" y="([^"]+)"/);
  assert.ok(firstPosition);
  assert.equal(
    Number(firstPosition[1]),
    slot.x - fitted.layout.lines[0].run.advance,
  );
  assert.equal(Number(firstPosition[2]), slot.y);
});

test("empty single-line slots reserve zero dimensions in both profiles", () => {
  const classic = makeResolvedVideoThemeFromSource(DEFAULT_VIDEO_THEME_SOURCE)
    .semantic.text.graphic.data;
  [classic, _slot().role].forEach((role) => {
    const slot = { ..._singleSlot(22, role), text: "" };
    const report = getTextFitReportFromContent({
      item: slot.item,
      revision: 16,
      slots: [slot],
    });
    assert.equal(report.ok, true);
    assert.equal(report.layouts[slot.slotId].width, 0);
    assert.equal(report.layouts[slot.slotId].height, 0);
  });
});
