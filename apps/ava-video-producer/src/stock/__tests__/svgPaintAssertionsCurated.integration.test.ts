/** Curated SVG typography assertions for SvgPaintAssertions and helpers. */

import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { SvgPaintAssertions } from "../../../tests/helpers/SvgPaintAssertions/SvgPaintAssertions";
import { getTextBoundsFromRun } from "../../textMetrics/getTextBoundsFromRun";
import { getTextRunFromText } from "../../textMetrics/getTextRunFromText";
import { getTextStyleFromTypeStyle } from "../../textMetrics/theme/getTextStyleFromTypeStyle/getTextStyleFromTypeStyle";
import { makeResolvedVideoThemeFromSource } from "../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import { VideoThemeProvider } from "../../videoTheme/VideoThemeProvider/VideoThemeProvider";
import { Text } from "../graphics-common/Text";
import { PlannerVisibilityAssertions } from "../presets/PersonLedSupportCalendar/PlannerVisibilityAssertions";
import { assertReleaseConnectorClearance } from "../presets/ReleaseRepairObligations/assertReleaseConnectorClearance";
import { getTextEnvelopesFromMarkup } from "../presets/SchemaColumnEvolution/getTextEnvelopesFromMarkup";
import { getChartSource } from "./chartSlots.fixtures";

function _getStyle(
  font: "figtreeStudio" | "inter" | "jetbrainsMono",
  fontSize: number,
  options?: Readonly<{ tracking?: number; weight?: number; tabular?: boolean }>,
) {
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

test("reads curated SVG attributes, tracking, tabular-nums, NFC, anchors and transforms", () => {
  const style = _getStyle("figtreeStudio", 16, {
    weight: 700,
    tracking: 2,
    tabular: true,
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
  assert.doesNotThrow(() => {
    return SvgPaintAssertions.assertTextCanvasBounds({ markup });
  });
});

test("measures GenericText curated presentation style, positioned tspans, spaces and fallback faces", () => {
  const source = getChartSource("inter");
  const markup = renderToStaticMarkup(
    createElement(VideoThemeProvider, {
      source,
      element: "none",
      children: createElement(
        "svg",
        {},
        createElement(Text, {
          role: "data",
          x: 60,
          y: 80,
          anchor: "start",
          children: "Cafe\u0301 ✓",
        }),
      ),
    }),
  );
  const paint = SvgPaintAssertions.getVisiblePaintEnvelopesFromMarkup(markup);
  const texts = paint.filter((entry) => {
    return entry.kind === "text";
  });
  assert.equal(texts.length, 6);
  const theme = makeResolvedVideoThemeFromSource(source);
  const style = _getStyle("inter", theme.semantic.text.graphic.data.fontSize);
  const run = getTextRunFromText({ text: "Cafe\u0301 ✓", style });
  assert.ok(run.ok);
  const overallRight = Math.max(
    ...texts.map((entry) => {
      return entry.right;
    }),
  );
  const expected = getTextBoundsFromRun({
    run: run.value,
    anchor: "start",
    baseline: 80,
  });
  assert.ok(Math.abs(overallRight - (60 + expected.xMax)) < 1 / 32);
  assert.doesNotThrow(() => {
    return SvgPaintAssertions.assertTextCanvasBounds({ markup });
  });
});

test("supports explicit supplied style or theme while still rejecting invalid style and letter-spacing", () => {
  const style = _getStyle("jetbrainsMono", 14, { tracking: -0.5 });
  const run = getTextRunFromText({ text: "0123", style });
  assert.ok(run.ok);
  const expected = getTextBoundsFromRun({
    run: run.value,
    anchor: "end",
    baseline: 50,
  });
  const markup =
    '<text x="120" y="50" font-size="14" text-anchor="end">0123</text>';
  const paint = SvgPaintAssertions.getVisiblePaintEnvelopesFromMarkup(markup, {
    style,
  });
  assert.equal(paint[0].left, 120 + expected.xMin);
  assert.equal(paint[0].right, 120 + expected.xMax);
  assert.throws(() => {
    return SvgPaintAssertions.assertTextCanvasBounds({
      markup:
        '<text x="10" y="20" style="font-family:\'Avandar Grove\';transform:rotate(10deg)">bad</text>',
    });
  }, /Unsupported/);
  assert.throws(() => {
    return SvgPaintAssertions.assertTextCanvasBounds({
      markup: '<text x="10" y="20" letter-spacing="wide">bad</text>',
    });
  }, /Unsupported/);
});

test("preset-local SVG helpers measure curated typography accurately without regressing Classic", () => {
  const boldStyle = _getStyle("figtreeStudio", 16, {
    weight: 700,
    tracking: 3,
  });
  const run = getTextRunFromText({ text: "WIDE", style: boldStyle });
  assert.ok(run.ok);
  const schemaMarkup =
    '<text aria-label="row" x="20" y="40" font-family="&#x27;Avandar Grove&#x27;" font-size="16" font-weight="700" letter-spacing="3px"><tspan x="20" dy="0">WIDE</tspan></text>';
  const envelopes = getTextEnvelopesFromMarkup(schemaMarkup);
  assert.equal(envelopes.length, 1);
  assert.equal(envelopes[0].right, 20 + run.value.advance);
  const plannerMarkup = `<text aria-label="slot" x="20" y="40" font-family="&#x27;Avandar Grove&#x27;" font-size="16" font-weight="700" letter-spacing="3px"><tspan x="20" dy="0">WIDE</tspan></text><rect data-booking="1" x="${20 + run.value.advance - 2}" y="20" width="20" height="30" fill="#fff"/>`;
  assert.throws(() => {
    return PlannerVisibilityAssertions.assertCommitmentLabelsVisible({
      markup: plannerMarkup,
      labels: ["slot"],
    });
  }, /Opaque booking covers slot/);
  const releaseMarkup = `<rect data-release-artifact="1" x="0" y="0" width="10" height="10"/><rect data-recipient-bay="1" x="0" y="100" width="10" height="10"/><text x="20" y="50" font-family="&#x27;Avandar Grove&#x27;" font-size="16" font-weight="700" letter-spacing="3px">WIDE</text><path data-obligation-unfold="a" stroke-width="2" d="M${20 + run.value.advance - 2} 30 V70"/><circle data-register-port="a" cx="${20 + run.value.advance - 2}" cy="75" r="5"/>`;
  assert.throws(() => {
    return assertReleaseConnectorClearance(releaseMarkup);
  }, /crosses complete text bounds/);
});
