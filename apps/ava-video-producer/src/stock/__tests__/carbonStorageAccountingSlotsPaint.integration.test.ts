/** Carbon Storage Accounting checked SVG paint parity and motion sync. */

import assert from "node:assert/strict";
import test from "node:test";
import { makeResolvedVideoThemeFromSource } from "../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import { makeVideoMotionFromTokens } from "../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import { getStockTextLayoutFromSlot } from "../contracts/stockTextLayout/getStockTextLayoutFromSlot";
import { getCarbonTimelineFromTheme } from "../presets/CarbonStorageAccounting/CarbonStorageAccountingTextGeometry";
import { stockContracts } from "../registry/stockContracts";
import { BoundaryBoundedCarbonCatchmentFixtures as fixtures } from "./BoundaryBoundedCarbonCatchmentFixtures";
import { assertGeospatialSlotPaint } from "./geospatialSlotAssertions";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type { Input } from "../presets/CarbonStorageAccounting/CarbonStorageAccounting.schema";

const preset = "carbon-storage-accounting";
const PRIMARY_FONTS = ["figtreeStudio", "inter", "jetbrainsMono"] as const;
const PRIMARY_WEIGHTS = [400, 500, 600, 700] as const;

const NET_SLOT_IDS = new Set([
  "copy.net",
  "net.retained",
  "net.emissions",
  "net.result",
  "net.subtractionMark",
  "net.equalsMark",
  "copy.accountingUnit",
]);

function _assertTimelineMatchesMotion(
  input: Readonly<Input>,
  source: VideoThemeSource,
  frame: number,
): void {
  const theme = makeResolvedVideoThemeFromSource(source);
  const motion = makeVideoMotionFromTokens(theme.semantic.motion);
  const pose = getCarbonTimelineFromTheme(input, theme)[frame];
  const cue = motion.ramp(frame, 44, motion.scale(10), motion.travel.easing);
  const transfer = motion.ramp(
    frame,
    60,
    motion.scale(48),
    motion.travel.easing,
  );
  assert.ok(
    Math.abs(pose.cueProgress - cue) < 1e-5 &&
      Math.abs(pose.transferProgress - transfer) < 1e-5,
  );
}

function _assertPaintedFrame(
  input: Readonly<Input>,
  source: VideoThemeSource,
  frame: number,
): void {
  _assertTimelineMatchesMotion(input, source, frame);
  const markup = fixtures.render(preset, input, source, frame);
  const showNet = input.showNetAccounting && frame >= 108;
  fixtures.slots(preset, input, source).forEach((slot) => {
    if (NET_SLOT_IDS.has(slot.slotId) && !showNet) {
      assert.doesNotMatch(
        markup,
        new RegExp(`data-text-slot="${slot.slotId.replaceAll(".", "\\.")}"`),
      );
      return;
    }
    const measured = getStockTextLayoutFromSlot(slot);
    assert.equal(measured.ok, true, slot.slotId);
    assertGeospatialSlotPaint(measured.value, markup);
  });
}

function _patchTightSecondaryTheme(): VideoThemeSource {
  return fixtures.patchTheme({
    font: "jetbrainsMono",
    lineHeight: 1.5,
    patch: {
      lineHeights: { tight: "1.1" },
      other: {
        video: {
          semantic: {
            text: {
              graphic: {
                secondary: {
                  family: "$atomic.fontFamily.selected",
                  size: "$fontSizes.md",
                  weight: "$atomic.fontWeight.regular",
                  lineHeight: "$lineHeights.tight",
                  color: "$color.textMuted",
                },
              },
            },
          },
        },
      },
    },
  });
}

test("carbon storage painted SVG spans match preflight before and after net accounting reveal", () => {
  const source = fixtures.theme("figtreeStudio");
  [
    stockContracts[preset].defaultInput,
    stockContracts[preset].fixtures[3].input,
    stockContracts[preset].fixtures[4].input,
  ].forEach((input) => {
    const report = fixtures.report(preset, input, source);
    assert.equal(report.ok, true, JSON.stringify(report.issues));
    [24, 54, 84, 150].forEach((frame) => {
      _assertPaintedFrame(input, source, frame);
    });
  });
});

test("carbon storage admits and paints all twelve primary face and weight instances", () => {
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
      _assertPaintedFrame(input, source, 150);
    });
  });
});

test("carbon storage rejects missing glyphs only in mounted net copy while admitting Classic", () => {
  const base = stockContracts[preset].defaultInput;
  const missingGlyphNet: Input = {
    ...base,
    copy: { ...base.copy, net: "Net 界" },
  };
  const hiddenNet: Input = { ...missingGlyphNet, showNetAccounting: false };
  const figtree = fixtures.theme("figtreeStudio");
  const failReport = fixtures.report(preset, missingGlyphNet, figtree);
  assert.equal(failReport.ok, false);
  assert.ok(
    failReport.issues.some((issue) => {
      return (
        issue.slotId === "copy.net" && issue.reason === "unsupported-sequence"
      );
    }),
    JSON.stringify(failReport.issues),
  );
  assert.throws(() => {
    return fixtures.renderDirect(preset, missingGlyphNet, figtree, 150);
  }, /copy\.net/);
  assert.equal(fixtures.report(preset, hiddenNet, figtree).ok, true);
  assert.doesNotThrow(() => {
    return fixtures.render(preset, hiddenNet, figtree, 150);
  });
  const classic = fixtures.classic();
  assert.equal(fixtures.report(preset, missingGlyphNet, classic).ok, true);
  assert.doesNotThrow(() => {
    return fixtures.render(preset, missingGlyphNet, classic, 150);
  });
});

test("carbon storage throws from CarbonCheckedOperatorMark in isolation when earlier slots pass", () => {
  const input = stockContracts[preset].defaultInput;
  const tightSecondary = _patchTightSecondaryTheme();
  const report = fixtures.report(preset, input, tightSecondary);
  assert.equal(report.ok, false);
  const failedIds = new Set(
    report.issues.map((issue) => {
      return issue.slotId;
    }),
  );
  assert.deepEqual(
    [...failedIds].sort(),
    ["net.equalsMark", "net.subtractionMark"],
    JSON.stringify(report.issues),
  );
  assert.throws(() => {
    return fixtures.renderDirect(preset, input, tightSecondary, 150);
  }, /net\.subtractionMark/);
  assert.doesNotThrow(() => {
    return fixtures.renderDirect(
      preset,
      { ...input, showNetAccounting: false },
      tightSecondary,
      150,
    );
  });
});
