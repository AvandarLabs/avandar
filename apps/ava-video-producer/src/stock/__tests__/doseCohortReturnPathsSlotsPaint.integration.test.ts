/** Dose Cohort Return Paths checked SVG paint parity across faces. */

import assert from "node:assert/strict";
import test from "node:test";
import { prop } from "@avandar/utils";
import { Motion } from "../../motion";
import { makeResolvedVideoThemeFromSource } from "../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import { makeVideoMotionFromTokens } from "../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import { getStockTextLayoutFromSlot } from "../contracts/stockTextLayout/getStockTextLayoutFromSlot";
import { getDoseTimelineFromTheme } from "../presets/DoseCohortReturnPaths/DoseCohortReturnPathsTextGeometry";
import { stockContracts } from "../registry/stockContracts";
import { ContourDoseObservationGlobeFixtures as fixtures } from "./ContourDoseObservationGlobeFixtures";
import { assertGeospatialSlotPaint } from "./geospatialSlotAssertions";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type { Input } from "../presets/DoseCohortReturnPaths/DoseCohortReturnPaths.schema";

const preset = "dose-cohort-return-paths";
const PRIMARY_FONTS = ["figtreeStudio", "inter", "jetbrainsMono"] as const;
const PRIMARY_WEIGHTS = [400, 500, 600, 700] as const;

function _getLiveSlotX(
  slotId: string,
  baseX: number,
  visitShifts: readonly number[],
): number {
  const match = slotId.match(/^visits\.(\d+)\.(label|fraction)$/);
  return match ? baseX + visitShifts[Number(match[1])] : baseX;
}

function _patchOversizedRole(role: "label" | "secondary"): VideoThemeSource {
  return fixtures.patchTheme({
    patch: {
      fontSizes: { giant: "180px" },
      other: {
        video: {
          semantic: {
            text: {
              graphic: {
                [role]: {
                  family: "$atomic.fontFamily.selected",
                  size: "$fontSizes.giant",
                  weight: "$atomic.fontWeight.bold",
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

function _assertPaintedFrame(
  input: Readonly<Input>,
  source: VideoThemeSource,
  frame: number,
): void {
  const markup = fixtures.render(preset, input, source, frame);
  const resolved = makeResolvedVideoThemeFromSource(source);
  const pose = getDoseTimelineFromTheme(input, resolved)[frame];
  const motion = makeVideoMotionFromTokens(resolved.semantic.motion);
  const liveShifts = input.visits.map((_visit, index) => {
    return Motion.mix({
      t: motion.ramp(
        frame,
        24 + index * motion.scaleStagger(18),
        motion.scale(24),
        motion.travel.easing,
      ),
      from: 35,
      to: 0,
    });
  });
  liveShifts.forEach((shift, index) => {
    assert.ok(Math.abs(shift - pose.visitShifts[index]) < 1e-5);
  });
  fixtures.slots(preset, input, source).forEach((slot) => {
    const measured = getStockTextLayoutFromSlot(slot);
    assert.equal(measured.ok, true, slot.slotId);
    assertGeospatialSlotPaint(measured.value, markup, {
      x: _getLiveSlotX(slot.slotId, slot.x, liveShifts),
      y: slot.y,
    });
  });
}

test("dose cohort return paths painted SVG spans match preflight and moving columns", () => {
  const source = fixtures.theme("figtreeStudio");
  [
    stockContracts[preset].defaultInput,
    stockContracts[preset].fixtures[3].input,
    stockContracts[preset].fixtures[4].input,
  ].forEach((input) => {
    const report = fixtures.report(preset, input, source);
    assert.equal(report.ok, true, JSON.stringify(report.issues));
    [18, 36, 54, 150].forEach((frame) => {
      _assertPaintedFrame(input, source, frame);
    });
  });
});

test("dose cohort return paths admits and paints all twelve primary face and weight instances", () => {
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
      _assertPaintedFrame(input, source, 36);
      _assertPaintedFrame(input, source, 150);
    });
  });
});

test("dose cohort return paths isolates SceneLabel throws and admits Classic", () => {
  const base = stockContracts[preset].defaultInput;
  const source = fixtures.theme("figtreeStudio");
  const retainedFail: Input = {
    ...base,
    copy: { ...base.copy, retained: "Retained 界" },
  };
  assert.deepEqual(
    fixtures.report(preset, retainedFail, source).issues.map((issue) => {
      return `${issue.slotId}:${issue.reason}`;
    }),
    ["copy.retained:unsupported-sequence"],
  );
  assert.throws(() => {
    return fixtures.renderDirect(preset, retainedFail, source, 150);
  }, /copy\.retained/);
  const classicSource = fixtures.classic();
  assert.equal(fixtures.report(preset, retainedFail, classicSource).ok, true);
  assert.doesNotThrow(() => {
    return fixtures.render(preset, retainedFail, classicSource, 150);
  });
});

test("dose cohort return paths isolates DoseRawText throws for BaselineCount and VisitHeader", () => {
  const base = stockContracts[preset].defaultInput;
  const whitespaceTop: Input = {
    ...base,
    sceneLabel: " ",
    showFractions: false,
    copy: { ...base.copy, baseline: " " },
  };
  const labelFailSource = _patchOversizedRole("label");
  assert.deepEqual(
    fixtures
      .report(preset, whitespaceTop, labelFailSource)
      .issues.map(prop("slotId")),
    ["baselineCount"],
  );
  assert.throws(() => {
    return fixtures.renderDirect(preset, whitespaceTop, labelFailSource, 150);
  }, /baselineCount/);
  const emptyVisitLabel: Input = {
    ...base,
    sceneLabel: " ",
    copy: { ...base.copy, baseline: " " },
    visits: base.visits.map((visit) => {
      return { ...visit, label: "" };
    }),
  };
  const secondaryFailSource = _patchOversizedRole("secondary");
  assert.throws(() => {
    return fixtures.renderDirect(
      preset,
      emptyVisitLabel,
      secondaryFailSource,
      150,
    );
  }, /visits\.0\.fraction/);
});
