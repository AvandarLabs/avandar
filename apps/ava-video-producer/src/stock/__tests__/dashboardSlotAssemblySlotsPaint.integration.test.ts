/** Dashboard Slot Assembly checked SVG paint parity across moving poses. */
import assert from "node:assert/strict";
import test from "node:test";
import { makeResolvedVideoThemeFromSource } from "../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import { makeVideoMotionFromTokens } from "../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import { getStockTextLayoutFromSlot } from "../contracts/stockTextLayout/getStockTextLayoutFromSlot";
import { getWidgetRectFromInput } from "../presets/DashboardSlotAssembly/getWidgetRectFromInput";
import { stockContracts } from "../registry/stockContracts";
import { CustodyDashboardApertureDetourFixtures as fixtures } from "./CustodyDashboardApertureDetourFixtures";
import { assertGeospatialSlotPaint } from "./geospatialSlotAssertions";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type { Input } from "../presets/DashboardSlotAssembly/DashboardSlotAssembly.schema";

const preset = "dashboard-slot-assembly";
const PRIMARY_FONTS = ["figtreeStudio", "inter", "jetbrainsMono"] as const;
const PRIMARY_WEIGHTS = [400, 500, 600, 700] as const;

function _getLiveSlotPose(
  input: Readonly<Input>,
  source: VideoThemeSource,
  slotId: string,
  frame: number,
): { x: number; y: number } | undefined {
  const match = slotId.match(/^widgets\.(\d+)\.(title|lines\.(\d+))$/);
  if (!match) {
    return undefined;
  }
  const widgetIndex = Number(match[1]);
  const widget = input.widgets[widgetIndex];
  const theme = makeResolvedVideoThemeFromSource(source);
  const rect = getWidgetRectFromInput({
    input,
    widgetId: widget.id,
    frame,
    motion: makeVideoMotionFromTokens(theme.semantic.motion),
  });
  const featured = widget.id === input.featuredWidgetId;
  const compact = input.layout === "feature-left" ? !featured : featured;
  if (match[2] === "title") {
    return { x: rect.x + 12, y: rect.y + 22 };
  }
  const lineIndex = Number(match[3]);
  const bodyLines = compact ? 2 : 3;
  return {
    x: rect.x + (widget.kind === "list" ? 22 : 12),
    y: rect.y + (compact ? 56 : 84) + lineIndex * bodyLines * 15.6,
  };
}

function _assertPaintedFrame(
  input: Readonly<Input>,
  source: VideoThemeSource,
  frame: number,
): void {
  const markup = fixtures.render(preset, input, source, frame);
  fixtures.slots(preset, input, source).forEach((slot) => {
    const measured = getStockTextLayoutFromSlot(slot);
    assert.equal(measured.ok, true, slot.slotId);
    assertGeospatialSlotPaint(
      measured.value,
      markup,
      _getLiveSlotPose(input, source, slot.slotId, frame),
    );
  });
}

test("dashboard slot assembly painted SVG spans match preflight across stationary and traveling panel poses", () => {
  const source = fixtures.theme("figtreeStudio");
  [
    stockContracts[preset].defaultInput,
    stockContracts[preset].fixtures[1].input,
  ].forEach((input) => {
    const report = fixtures.report(preset, input, source);
    assert.equal(report.ok, true, JSON.stringify(report.issues));
    [18, 52, 80, 150].forEach((frame) => {
      _assertPaintedFrame(input, source, frame);
    });
  });

  const minimumMarkup = fixtures.render(
    preset,
    stockContracts[preset].fixtures[1].input,
    source,
    150,
  );
  assert.doesNotMatch(minimumMarkup, /data-text-slot="scopeLabel"/);
});

test("dashboard slot assembly admits and paints all twelve primary face and weight instances", () => {
  const input = stockContracts[preset].defaultInput;
  PRIMARY_FONTS.forEach((font) => {
    PRIMARY_WEIGHTS.forEach((weight) => {
      const source = fixtures.patchDataText({ font, weight });
      const report = fixtures.report(preset, input, source);
      assert.equal(
        report.ok,
        true,
        `${font}/${weight}:${JSON.stringify(report.issues)}`,
      );
      _assertPaintedFrame(input, source, 52);
      _assertPaintedFrame(input, source, 150);
    });
  });
});

test("dashboard slot assembly rejects missing glyphs under curated faces while keeping Classic admission", () => {
  const missingGlyphInput: Input = {
    ...stockContracts[preset].defaultInput,
    boardTitle: "Stock overview 界",
  };
  PRIMARY_FONTS.forEach((font) => {
    const source = fixtures.theme(font);
    const report = fixtures.report(preset, missingGlyphInput, source);
    assert.equal(report.ok, false);
    assert.ok(
      report.issues.some((issue) => {
        return (
          issue.slotId === "boardTitle" &&
          issue.reason === "unsupported-sequence"
        );
      }),
      `${font}:${JSON.stringify(report.issues)}`,
    );
    assert.throws(() => {
      return fixtures.render(preset, missingGlyphInput, source, 150);
    });
  });
  const classicTheme = fixtures.theme("arial");
  assert.equal(
    fixtures.report(preset, missingGlyphInput, classicTheme).ok,
    true,
  );
  assert.doesNotThrow(() => {
    return fixtures.render(preset, missingGlyphInput, classicTheme, 150);
  });
});
