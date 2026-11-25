/** Term Limited Revenue Share checked paint, face matrix, and legacy guards. */
import assert from "node:assert/strict";
import test from "node:test";
import { getScopedVideoThemeSource } from "../../videoTheme/VideoThemeScope/getScopedVideoThemeSource/getScopedVideoThemeSource";
import { getStockTextLayoutFromSlot } from "../contracts/stockTextLayout/getStockTextLayoutFromSlot";
import { stockContracts } from "../registry/stockContracts";
import { assertGeospatialSlotPaint } from "./geospatialSlotAssertions";
import { RevenueBoundaryApertureSupportFixtures as fixtures } from "./RevenueBoundaryApertureSupportFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type { TextSlot } from "../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../presets/TermLimitedRevenueShare/TermLimitedRevenueShare.schema";

const preset = "term-limited-revenue-share";
const PRIMARY_FONTS = ["figtreeStudio", "inter", "jetbrainsMono"] as const;
const PRIMARY_WEIGHTS = [400, 500, 600, 700] as const;

function _patchSemantic(
  semantic: Record<string, unknown>,
  font = "figtreeStudio",
  lineHeight = 1.5,
): VideoThemeSource {
  return getScopedVideoThemeSource({
    outer: fixtures.theme(font, lineHeight),
    inner: { patches: [{ other: { video: { semantic } } }] },
  });
}

function _getLocalPose(
  slot: TextSlot,
): Readonly<{ x: number; y: number }> | undefined {
  if (slot.slotId.endsWith(".label") && slot.slotId.startsWith("periods.")) {
    return { x: 0, y: 0 };
  }
  const amountMatch = /^periods\.\d+\.amounts\.(\d+)$/u.exec(slot.slotId);
  if (amountMatch) {
    return { x: 18 + Number(amountMatch[1]) * 115, y: 110 };
  }
  return undefined;
}

function _assertPaintedFrame(
  input: Input,
  source: VideoThemeSource,
  frame: number,
): void {
  const markup = fixtures.render(preset, input, source, frame);
  fixtures.slots(preset, input, source).forEach((slot) => {
    const measured = getStockTextLayoutFromSlot(slot);
    assert.equal(measured.ok, true, slot.slotId);
    assertGeospatialSlotPaint(measured.value, markup, _getLocalPose(slot));
  });
}

test("term limited revenue share painted SVG spans match preflight across stacked and side-by-side poses", () => {
  const stackedWithAmounts: Input = {
    ...stockContracts[preset].defaultInput,
    arrangementLayout: "stacked",
    showAmounts: true,
  };
  const figtreeSource = fixtures.theme("figtreeStudio");
  const stackedReport = fixtures.report(
    preset,
    stackedWithAmounts,
    figtreeSource,
  );
  assert.equal(stackedReport.ok, true, JSON.stringify(stackedReport.issues));
  [12, 80, 150].forEach((frame) => {
    _assertPaintedFrame(stackedWithAmounts, figtreeSource, frame);
  });

  const sideBySideControl: Input = {
    ...stockContracts[preset].defaultInput,
    arrangement: {
      ...stockContracts[preset].defaultInput.arrangement,
      termBoundaryLabel: " ",
    },
  };
  const interSource = fixtures.theme("inter");
  const sideReport = fixtures.report(preset, sideBySideControl, interSource);
  assert.equal(sideReport.ok, true, JSON.stringify(sideReport.issues));
  [12, 80, 150].forEach((frame) => {
    _assertPaintedFrame(sideBySideControl, interSource, frame);
  });

  const stackedMarkup = fixtures.render(
    preset,
    stackedWithAmounts,
    figtreeSource,
    150,
  );
  assert.match(stackedMarkup, /data-text-slot="periods\.0\.amounts\.0"/);
  assert.match(stackedMarkup, /aria-label="60\.00"/);
  assert.match(stackedMarkup, /data-text-slot="ruler\.start"/);
  assert.match(stackedMarkup, /aria-label="0"/);
  assert.match(stackedMarkup, /data-text-slot="ruler\.end"/);
  assert.match(stackedMarkup, /aria-label="100"/);
});

test("term limited revenue share admits and paints all twelve primary face and weight instances", () => {
  const input: Input = {
    ...stockContracts[preset].defaultInput,
    arrangementLayout: "stacked",
    showAmounts: true,
  };
  PRIMARY_FONTS.forEach((font) => {
    PRIMARY_WEIGHTS.forEach((weight) => {
      const source = _patchSemantic(
        { text: { graphic: { data: { weight } } } },
        font,
      );
      const report = fixtures.report(preset, input, source);
      assert.equal(
        report.ok,
        true,
        `${font}/${weight}:${JSON.stringify(report.issues)}`,
      );
      _assertPaintedFrame(input, source, 150);
    });
  });
});

test("term limited revenue share retains Classic unbounded raw text while rejecting generic overflow and missing glyphs", () => {
  const stackedInput: Input = {
    ...stockContracts[preset].defaultInput,
    arrangementLayout: "stacked",
    showAmounts: true,
  };
  fixtures.validateDocument({
    atomic: { size: { huge: 40 } },
  });
  const oversizedClassic = _patchSemantic(
    { text: { graphic: { data: { size: 40 } } } },
    "arial",
  );
  assert.equal(
    fixtures.report(preset, stackedInput, oversizedClassic).ok,
    true,
  );
  assert.doesNotThrow(() => {
    return fixtures.render(preset, stackedInput, oversizedClassic, 150);
  });

  const oversizedGeneric = _patchSemantic(
    { text: { graphic: { data: { size: 40 } } } },
    "inter",
  );
  const genericReport = fixtures.report(preset, stackedInput, oversizedGeneric);
  assert.equal(genericReport.ok, false);
  assert.ok(
    genericReport.issues.some((issue) => {
      return issue.slotId === "periods.0.amounts.0";
    }) &&
      genericReport.issues.some((issue) => {
        return issue.slotId === "ruler.start";
      }),
    JSON.stringify(genericReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, stackedInput, oversizedGeneric, 150);
  });

  const missingGlyph: Input = {
    ...stackedInput,
    arrangement: {
      ...stackedInput.arrangement,
      label: "Demo distribution 界",
    },
  };
  const missingReport = fixtures.report(
    preset,
    missingGlyph,
    fixtures.theme("figtreeStudio"),
  );
  assert.equal(missingReport.ok, false);
  assert.ok(
    missingReport.issues.some((issue) => {
      return (
        issue.slotId === "arrangement.label" &&
        issue.reason === "unsupported-sequence"
      );
    }),
    JSON.stringify(missingReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(
      preset,
      missingGlyph,
      fixtures.theme("figtreeStudio"),
      150,
    );
  });
});
