/** Shared stock preflight and SVG drawing use the same measured labels. */
import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { getTextPresentationFromRun } from "../../textMetrics/theme/getTextPresentationFromRun";
import { makeResolvedVideoThemeFromSource } from "../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import { VideoThemeProvider } from "../../videoTheme/VideoThemeProvider/VideoThemeProvider";
import { getTextFitReportFromContent } from "../contracts/stockTextLayout/getTextFitReportFromContent";
import { FitText } from "../primitives/FitText/FitText";
import {
  getFittedStockTextLayout,
  wrapTextToLines,
} from "../primitives/FitText/wrapTextToLines";
import { LabelSlots } from "../primitives/LabelSlots/LabelSlots";
import {
  createStockTextLayoutSource,
  createWrappedLayoutSlot,
  getGraphemeRangesFromLayout,
  renderFittedSlot,
} from "./stockTextLayout.fixtures";

test("Figtree fits narrow authored copy at its measured fixed size", () => {
  const source = createStockTextLayoutSource();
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
  const slot = createWrappedLayoutSlot();
  const report = getTextFitReportFromContent({
    item: slot.item,
    revision: 1,
    slots: [slot, { ...slot, text: "other" }],
  });
  assert.equal(report.ok, false);
  assert.equal(report.issues[0].reason, "invalid-input");
  assert.equal(report.issues[0].field, "slotId");
});

test("the same slot passes Figtree and reports JetBrains word width with its identity", () => {
  const slot = createWrappedLayoutSlot();
  const narrow = getTextFitReportFromContent({
    item: slot.item,
    revision: "edit-7",
    slots: [slot],
  });
  const monoRole = makeResolvedVideoThemeFromSource(
    createStockTextLayoutSource("jetbrainsMono"),
  ).semantic.text.graphic.data;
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
    return renderFittedSlot(slot, createStockTextLayoutSource("jetbrainsMono"));
  }, /fixture\/row.0.label: word-overflow/);
});

test("report and fitted adapter retain identical wrapped lines and original NFC ranges", () => {
  const slot = createWrappedLayoutSlot({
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
  assert.deepEqual(getGraphemeRangesFromLayout(fitted.layout, "é"), [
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
  const slot = createWrappedLayoutSlot({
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
  assert.ok(fitted.profile === "generic");
  const markup = renderFittedSlot(slot);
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
    spans.map((entry) => {
      return [Number(entry[1]), Number(entry[2]), entry[3]];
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
  const slot = createWrappedLayoutSlot({ text: "A\tB", width: 100 });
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
      source: createStockTextLayoutSource(),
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
      source: createStockTextLayoutSource(),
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
  const slot = createWrappedLayoutSlot({ text: "A界" });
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
  const slot = createWrappedLayoutSlot({ text: "界" });
  assert.throws(() => {
    return renderToStaticMarkup(
      createElement(VideoThemeProvider, {
        source: createStockTextLayoutSource(),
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
    const source = createStockTextLayoutSource("figtreeStudio", numeric);
    const role =
      makeResolvedVideoThemeFromSource(source).semantic.text.graphic.data;
    const slot = createWrappedLayoutSlot({ role, text: "1→✓", width: 100 });
    const report = getTextFitReportFromContent({
      item: slot.item,
      revision: 8,
      slots: [slot],
    });
    assert.equal(report.ok, true);
    const fitted = report.layouts[slot.slotId];
    assert.ok(fitted.profile === "generic");
    const run = fitted.layout.lines[0].run;
    assert.equal(run.figures, numeric === "normal" ? "normal" : "tabular");
    assert.equal(run.graphemes[0].source.weight, 700);
    assert.equal(run.graphemes[2].source.weight, 400);
    assert.notEqual(run.graphemes[2].source.fontId, "figtreeStudio");
    const presentation = getTextPresentationFromRun({
      style: fitted.style,
      run,
    });
    assert.ok(presentation.profile === "generic");
    const markup = renderFittedSlot(slot, source);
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

test("generic end anchors shift the complete measured run before placing spans", () => {
  const slot = createWrappedLayoutSlot({
    text: "W i",
    width: 100,
    anchor: "end",
  });
  const fitted = getFittedStockTextLayout({ ...slot, fontSize: 14 });
  assert.ok(fitted.profile === "generic");
  const markup = renderFittedSlot(slot);
  const firstPosition = markup.match(/<tspan x="([^"]+)" y="([^"]+)"/);
  assert.ok(firstPosition);
  assert.equal(
    Number(firstPosition[1]),
    slot.x - fitted.layout.lines[0].run.advance,
  );
  assert.equal(Number(firstPosition[2]), slot.y);
});
