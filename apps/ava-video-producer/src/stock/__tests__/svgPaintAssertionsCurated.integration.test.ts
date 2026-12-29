/** Curated SVG typography assertions for SvgPaintAssertions and helpers. */

import assert from "node:assert/strict";
import test from "node:test";
import { propEq } from "@avandar/utils";
import { createElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { SvgPaintAssertions } from "../../../tests/helpers/SvgPaintAssertions/SvgPaintAssertions";
import { SvgTextEnvelopes } from "../../../tests/helpers/SvgPaintAssertions/SvgTextEnvelopes";
import { getTextBoundsFromRun } from "../../textMetrics/getTextBoundsFromRun";
import { getTextRunFromText } from "../../textMetrics/getTextRunFromText";
import { getTextStyleFromTypeStyle } from "../../textMetrics/theme/getTextStyleFromTypeStyle/getTextStyleFromTypeStyle";
import { makeResolvedVideoThemeFromSource } from "../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import { VideoThemeProvider } from "../../videoTheme/VideoThemeProvider/VideoThemeProvider";
import { Text } from "../graphics-common/Text";
import { PlannerVisibilityAssertions } from "../presets/PersonLedSupportCalendar/PlannerVisibilityAssertions";
import { assertReleaseConnectorClearance } from "../presets/ReleaseRepairObligations/assertReleaseConnectorClearance";
import { makeFullRetryCaptionIdentifiesCaptionFromCaption } from "../presets/ResumableByteTransfer/__tests__/ResumableByteTransfer.test/makeFullRetryCaptionIdentifiesCaptionFromCaption";
import { DEFAULT_INPUT as RESUMABLE_DEFAULT_INPUT } from "../presets/ResumableByteTransfer/ResumableByteTransfer.fixtures";
import { getTextEnvelopesFromMarkup } from "../presets/SchemaColumnEvolution/getTextEnvelopesFromMarkup";
import { FitText } from "../primitives/FitText/FitText";
import { stockContracts } from "../registry/stockContracts";
import { stockRenderers } from "../registry/stockRenderers/stockRenderers";
import { getChartSource } from "./chartSlots.fixtures";
import { SupportAllocationAlignmentGisFixtures as gisFixtures } from "./SupportAllocationAlignmentGisFixtures";
import type { TextStyle } from "../../textMetrics/textMetrics.types";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";

function _getStyle({
  font,
  fontSize,
  options,
}: Readonly<{
  font: "figtreeStudio" | "inter" | "jetbrainsMono";
  fontSize: number;
  options?: Readonly<{ tracking?: number; weight?: number; tabular?: boolean }>;
}>): TextStyle {
  const theme = makeResolvedVideoThemeFromSource(getChartSource(font));
  const resolved = getTextStyleFromTypeStyle({
    role: {
      ...theme.semantic.text.graphic.data,
      fontWeight: options?.weight ?? 400,
      letterSpacing: (options?.tracking ?? 0) / fontSize,
      fontVariantNumeric: options?.tabular ? "tabular-nums" : "normal",
    },
    sizePx: fontSize,
    defaultLineHeight: 1.3,
  });
  assert.ok(resolved.ok && resolved.value.profile === "generic");
  return resolved.value;
}

function _renderCuratedSvg({
  source,
  content,
}: Readonly<{ source: VideoThemeSource; content: ReactNode }>): string {
  return renderToStaticMarkup(
    createElement(VideoThemeProvider, {
      source,
      element: "none",
      children: createElement("svg", {}, content),
    }),
  );
}

test("reads curated SVG attributes, tracking, tabular-nums, NFC, anchors and transforms", () => {
  const style = _getStyle({
    font: "figtreeStudio",
    fontSize: 16,
    options: {
      weight: 700,
      tracking: 2,
      tabular: true,
    },
  });
  const run = getTextRunFromText({ text: "Cafe\u0301 11", style });
  assert.ok(run.ok);
  const expected = getTextBoundsFromRun({
    run: run.value,
    anchor: "middle",
    baseline: 40,
  });
  const markup =
    '<g transform="translate(10 20) scale(2)"><text data-text-slot="card.title" x="100" y="40" font-family="&#x27;Avandar Grove&#x27;" font-size="16" font-weight="700" letter-spacing="2px" font-variant-numeric="tabular-nums" text-anchor="middle">Cafe&#x301; 11</text></g>';
  const paint = SvgPaintAssertions.getVisiblePaintEnvelopesFromMarkup(markup);
  assert.equal(paint.length, 1);
  assert.equal(paint[0].left, 10 + 2 * (100 + expected.xMin));
  assert.equal(paint[0].right, 10 + 2 * (100 + expected.xMax));
  assert.equal(paint[0].top, 20 + 2 * expected.yMin);
  assert.equal(paint[0].bottom, 20 + 2 * expected.yMax);
  SvgPaintAssertions.assertTextCanvasBounds({ markup });
});

test("groups per-grapheme tspans into line envelopes and keeps real overprint detection", () => {
  const singleMarkup = _renderCuratedSvg({
    source: getChartSource("inter"),
    content: createElement(Text, {
      role: "data",
      x: 60,
      y: 80,
      children: "Cafe\u0301 ✓",
    }),
  });
  const texts = SvgTextEnvelopes.getTextLineEnvelopesFromMarkup(singleMarkup);
  assert.equal(texts.length, 1);
  assert.equal(texts[0].text, "Caf\u00e9 ✓");
  const theme = makeResolvedVideoThemeFromSource(getChartSource("inter"));
  const style = _getStyle({
    font: "inter",
    fontSize: theme.semantic.text.graphic.data.fontSize,
  });
  const run = getTextRunFromText({ text: "Cafe\u0301 ✓", style });
  assert.ok(run.ok);
  const expected = getTextBoundsFromRun({
    run: run.value,
    anchor: "start",
    baseline: 80,
  });
  assert.ok(Math.abs(texts[0].right - (60 + expected.xMax)) < 1 / 32);
  SvgPaintAssertions.assertTextCanvasBounds({ markup: singleMarkup });
  SvgPaintAssertions.assertPaintClearance({ texts, rectangles: [] });
});

test("clears non-overlapping curated Text and FitText while rejecting genuine curated overprint", () => {
  const multiMarkup = _renderCuratedSvg({
    source: getChartSource("figtreeStudio"),
    content: createElement(
      "g",
      {},
      createElement(Text, {
        role: "data",
        x: 40,
        y: 50,
        children: "Sample Label",
      }),
      createElement(FitText, {
        text: "Two wrapped curated lines",
        x: 40,
        y: 120,
        width: 110,
        fontSize: 16,
        maxLines: 3,
      }),
    ),
  });
  const clearTexts =
    SvgTextEnvelopes.getTextLineEnvelopesFromMarkup(multiMarkup);
  assert.ok(clearTexts.length >= 3);
  SvgPaintAssertions.assertPaintClearance({
    texts: clearTexts,
    rectangles: [],
  });
  const overlapMarkup = _renderCuratedSvg({
    source: getChartSource("jetbrainsMono"),
    content: createElement(
      "g",
      {},
      createElement(Text, { role: "data", x: 60, y: 80, children: "First" }),
      createElement(Text, { role: "data", x: 65, y: 80, children: "Second" }),
    ),
  });
  assert.throws(() => {
    SvgPaintAssertions.assertPaintClearance({
      texts: SvgTextEnvelopes.getTextLineEnvelopesFromMarkup(overlapMarkup),
      rectangles: [],
    });
  }, /Text overprint/);
});

test("enforces CSS style precedence, supplied style fallback, and no-shaping CSS guards", () => {
  const style20 = _getStyle({
    font: "figtreeStudio",
    fontSize: 20,
    options: { weight: 700 },
  });
  const run20 = getTextRunFromText({ text: "ABCD", style: style20 });
  assert.ok(run20.ok);
  const precedence = SvgPaintAssertions.getVisiblePaintEnvelopesFromMarkup(
    '<text x="10" y="40" font-size="10" style="font-family:&#x27;Avandar Grove&#x27;;font-size:20px;font-weight:700">ABCD</text>',
  );
  const expected20 = getTextBoundsFromRun({
    run: run20.value,
    anchor: "start",
    baseline: 40,
  });
  assert.equal(precedence[0].right, 10 + expected20.xMax);
  const monoStyle = _getStyle({
    font: "jetbrainsMono",
    fontSize: 14,
    options: { tracking: -0.5 },
  });
  const monoRun = getTextRunFromText({ text: "0123", style: monoStyle });
  assert.ok(monoRun.ok);
  const fallback = SvgPaintAssertions.getVisiblePaintEnvelopesFromMarkup(
    '<text x="120" y="50" font-size="14" text-anchor="end">0123</text>',
    { style: monoStyle },
  );
  assert.equal(
    fallback[0].left,
    120 +
      getTextBoundsFromRun({ run: monoRun.value, anchor: "end", baseline: 50 })
        .xMin,
  );
  [
    "style=\"font-family:'Avandar Grove';font-kerning:normal\"",
    "style=\"font-family:'Avandar Grove';font-variant-ligatures:common-ligatures\"",
    "style=\"font-family:'Avandar Grove';font-synthesis:weight\"",
    "style=\"font-family:'Avandar Grove';font-optical-sizing:auto\"",
    "style=\"font-family:'Avandar Grove';transform:rotate(10deg)\"",
    'letter-spacing="wide"',
  ].forEach((badAttribute) => {
    assert.throws(() => {
      return SvgPaintAssertions.assertTextCanvasBounds({
        markup: `<text x="10" y="20" ${badAttribute}>bad</text>`,
      });
    }, /Unsupported/);
  });
});

const TEST_PROPS = { frame: 200, accent: "#aabbcc", id: "test" };

function _renderInter({
  render,
  source = getChartSource("inter"),
}: Readonly<{ render: () => ReactNode; source?: VideoThemeSource }>): string {
  return _renderCuratedSvg({ source, content: render() });
}

test("preset-local SVG helpers measure real curated-theme preset renders accurately", () => {
  assertReleaseConnectorClearance(
    _renderInter({
      render: () => {
        return stockRenderers["release-repair-obligations"](
          TEST_PROPS,
          stockContracts["release-repair-obligations"].defaultInput,
        );
      },
    }),
  );
  const schemaEnvelopes = getTextEnvelopesFromMarkup(
    _renderInter({
      render: () => {
        return stockRenderers["schema-column-evolution"](
          TEST_PROPS,
          stockContracts["schema-column-evolution"].defaultInput,
        );
      },
    }),
  );
  assert.ok(
    schemaEnvelopes.length > 0 &&
      schemaEnvelopes.every((entry) => {
        return entry.right > entry.left && entry.bottom > entry.top;
      }),
  );
  const base = stockContracts["person-led-support-calendar"].fixtures[1].input;
  const commitment = {
    ...base.commitments[1],
    label: "-",
    agreedBandId: base.timeBands[1].id,
  };
  PlannerVisibilityAssertions.assertCommitmentLabelsVisible({
    markup: _renderInter({
      render: () => {
        return stockRenderers["person-led-support-calendar"](
          { ...TEST_PROPS, frame: 150 },
          { ...base, commitments: [base.commitments[0], commitment] },
        );
      },
      source: gisFixtures.theme("inter"),
    }),
    labels: ["-"],
  });
});

test("direct SVG test consumers measure real curated FitText and preset text markup", () => {
  const fitEnvelopes = SvgTextEnvelopes.getTextElementEnvelopesFromMarkup(
    _renderCuratedSvg({
      source: getChartSource("figtreeStudio"),
      content: createElement(FitText, {
        text: "WIDE LABEL",
        x: 20,
        y: 40,
        width: 140,
        fontSize: 16,
        maxLines: 2,
      }),
    }),
  );
  assert.equal(fitEnvelopes.length, 1);
  assert.equal(fitEnvelopes[0].ariaLabel, "WIDE LABEL");
  assert.equal(fitEnvelopes[0].lines.filter(propEq("kind", "text")).length, 1);
  const transferMarkup = _renderInter({
    render: () => {
      return stockRenderers["resumable-byte-transfer"](
        { ...TEST_PROPS, frame: 150 },
        RESUMABLE_DEFAULT_INPUT,
      );
    },
  });
  const rawCaption = [
    ...transferMarkup.matchAll(/<text\b[^>]*>[\s\S]*?<\/text>/g),
  ].find(([element]) => {
    return element.includes(
      `aria-label="${RESUMABLE_DEFAULT_INPUT.labels.retry}"`,
    );
  })?.[0];
  assert.ok(rawCaption);
  const measured = makeFullRetryCaptionIdentifiesCaptionFromCaption({
    caption: rawCaption,
    input: RESUMABLE_DEFAULT_INPUT,
  });
  assert.ok(measured.right > measured.x && measured.fontSize > 0);
});
