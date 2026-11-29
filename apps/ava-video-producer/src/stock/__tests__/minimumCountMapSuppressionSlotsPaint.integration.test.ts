/** Minimum Count Map Suppression SVG paint and timeline parity tests. */

import assert from "node:assert/strict";
import test from "node:test";
import { prop } from "@avandar/utils";
import { makeResolvedVideoThemeFromSource } from "../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import { makeVideoMotionFromTokens } from "../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import { getStockTextLayoutFromSlot } from "../contracts/stockTextLayout/getStockTextLayoutFromSlot";
import { makeCountCopyPositionFromFrame } from "../presets/MinimumCountMapSuppression/makeCountCopyPositionFromFrame";
import { getMinimumCountTimelineFromTheme } from "../presets/MinimumCountMapSuppression/MinimumCountMapSuppressionTextGeometry";
import { stockContracts } from "../registry/stockContracts";
import { assertGeospatialSlotPaint } from "./geospatialSlotAssertions";
import { SuppressionReconnectClinicRevisitsFixtures as fixtures } from "./SuppressionReconnectClinicRevisitsFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type { Input } from "../presets/MinimumCountMapSuppression/MinimumCountMapSuppression.schema";

const preset = "minimum-count-map-suppression";
const PRIMARY_FONTS = ["figtreeStudio", "inter", "jetbrainsMono"] as const;
const PRIMARY_WEIGHTS = [400, 500, 600, 700] as const;

function _getReleasedPose(
  source: VideoThemeSource,
  frame: number,
  slotId: string,
): Readonly<{ x: number; y: number }> | undefined {
  const match = slotId.match(/^cells\.(\d)\.public\.count$/);
  if (!match) {
    return undefined;
  }
  const resolved = makeResolvedVideoThemeFromSource(source);
  return makeCountCopyPositionFromFrame({
    frame,
    index: Number(match[1]),
    motion: makeVideoMotionFromTokens(resolved.semantic.motion),
  });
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
      _getReleasedPose(source, frame, slot.slotId),
    );
  });
}

function _patchBoldInterValue(): VideoThemeSource {
  return fixtures.patchTheme({
    font: "inter",
    patch: {
      other: {
        video: {
          atomic: { fontWeight: { selected: 700 } },
          semantic: {
            text: {
              graphic: {
                value: {
                  family: "$atomic.fontFamily.selected",
                  size: "$fontSizes.xs",
                  weight: "$atomic.fontWeight.selected",
                  lineHeight: "$lineHeights.selected",
                  color: "$color.text",
                },
              },
            },
          },
        },
      },
    },
  });
}

test("minimum count map suppression pure timeline agrees with makeVideoMotionFromTokens within 1e-3", () => {
  const input = stockContracts[preset].defaultInput;
  [0.8, 1, 1.5].forEach((tempo) => {
    const source = fixtures.patchTheme({
      patch: {
        other: {
          video: {
            atomic: { tempo: { selected: tempo } },
            semantic: { motion: { tempo: "$atomic.tempo.selected" } },
          },
        },
      },
    });
    const resolved = makeResolvedVideoThemeFromSource(source);
    const motion = makeVideoMotionFromTokens(resolved.semantic.motion);
    const timeline = getMinimumCountTimelineFromTheme(input, resolved);
    [0, 60, 106, 115, 121, 135, 150].forEach((frame) => {
      timeline[frame].releasedTokens.forEach((token) => {
        const rendered = makeCountCopyPositionFromFrame({
          frame,
          index: token.index,
          motion,
        });
        assert.ok(Math.abs(token.x - rendered.x) < 1e-3);
        assert.ok(Math.abs(token.y - rendered.y) < 1e-3);
      });
    });
  });
});

test("minimum count map suppression painted SVG spans match preflight across frames, toggles, and Classic", () => {
  const input = stockContracts[preset].defaultInput;
  const source = fixtures.theme("figtreeStudio");
  assert.equal(fixtures.report(preset, input, source).ok, true);
  [40, 121, 150].forEach((frame) => {
    _assertPaintedFrame(input, source, frame);
  });
  const hiddenMarkup = fixtures.render(
    preset,
    { ...input, showLocalCounts: false },
    source,
    150,
  );
  assert.doesNotMatch(hiddenMarkup, /data-text-slot="cells\.0\.local\.count"/);
  const classicSource = fixtures.classic();
  assert.equal(fixtures.report(preset, input, classicSource).ok, true);
  assert.doesNotThrow(() => {
    return fixtures.render(preset, input, classicSource, 150);
  });
});

test("minimum count map suppression admits and paints all twelve primary face and weight instances", () => {
  const base = stockContracts[preset].defaultInput;
  const noZeroCircle: Input = {
    ...base,
    cells: base.cells.map((cell) => {
      return cell.count === 0 ? { ...cell, count: 6 } : cell;
    }),
  };
  PRIMARY_FONTS.forEach((font) => {
    PRIMARY_WEIGHTS.forEach((weight) => {
      const source = fixtures.patchDataText({ font, weight });
      const report = fixtures.report(preset, noZeroCircle, source);
      assert.equal(
        report.ok,
        true,
        `${font}/${weight}:${JSON.stringify(report.issues)}`,
      );
      _assertPaintedFrame(noZeroCircle, source, 150);
    });
  });
  [600, 700].forEach((weight) => {
    const zeroReport = fixtures.report(
      preset,
      base,
      fixtures.patchDataText({ font: "inter", weight }),
    );
    assert.equal(zeroReport.ok, false);
    assert.ok(
      zeroReport.issues.some((issue) => {
        return (
          issue.slotId === "cells.2.public.count" &&
          issue.reason === "word-overflow"
        );
      }),
      JSON.stringify(zeroReport.issues),
    );
  });
});

test("minimum count map suppression checked paint components throw individually in direct render", () => {
  const base = stockContracts[preset].defaultInput;
  const source = fixtures.theme("figtreeStudio");
  const missingContext: Input = {
    ...base,
    copy: { ...base.copy, context: "Geography 界" },
  };
  assert.throws(() => {
    return fixtures.renderDirect(preset, missingContext, source, 150);
  }, /copy\.context/);
  const missingCellLabel: Input = {
    ...base,
    cells: base.cells.map((cell, index) => {
      return index === 0 ? { ...cell, label: "Cell 界" } : cell;
    }),
  };
  assert.throws(() => {
    return fixtures.renderDirect(preset, missingCellLabel, source, 150);
  }, /cells\.0\.local\.label/);
  const boldInterValue = _patchBoldInterValue();
  const valueReport = fixtures.report(preset, base, boldInterValue);
  assert.deepEqual(valueReport.issues.map(prop("slotId")), [
    "cells.2.public.count",
  ]);
  assert.throws(() => {
    return fixtures.renderDirect(preset, base, boldInterValue, 150);
  }, /cells\.2\.public\.count/);
});
