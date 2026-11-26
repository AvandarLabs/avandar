/** Cluster Epicurve Link checked SVG paint and lifted-pose parity. */

import assert from "node:assert/strict";
import test from "node:test";
import { makeResolvedVideoThemeFromSource } from "../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import { makeVideoMotionFromTokens } from "../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import { getStockTextLayoutFromSlot } from "../contracts/stockTextLayout/getStockTextLayoutFromSlot";
import { getClusterTimelineFromTheme } from "../presets/ClusterEpicurveLink/ClusterEpicurveLinkTextGeometry";
import { getCasePositionsFromInput } from "../presets/ClusterEpicurveLink/getCasePositionsFromInput";
import { stockContracts } from "../registry/stockContracts";
import { ChosenClassroomClusterColdChainFixtures as fixtures } from "./ChosenClassroomClusterColdChainFixtures";
import { assertGeospatialSlotPaint } from "./geospatialSlotAssertions";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type { TextSlot } from "../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../presets/ClusterEpicurveLink/ClusterEpicurveLink.schema";

const preset = "cluster-epicurve-link";
const PRIMARY_FONTS = ["figtreeStudio", "inter", "jetbrainsMono"] as const;
const PRIMARY_WEIGHTS = [400, 500, 600, 700] as const;

function _getLiveSlotPose(
  input: Readonly<Input>,
  source: VideoThemeSource,
  slot: Readonly<TextSlot>,
  frame: number,
): { x: number; y: number } | undefined {
  const match = slot.slotId.match(/^cases\.(\d+)\.lifted$/);
  if (!match) {
    return undefined;
  }
  const index = Number(match[1]);
  const theme = makeResolvedVideoThemeFromSource(source);
  const motion = makeVideoMotionFromTokens(theme.semantic.motion);
  const pose = getClusterTimelineFromTheme(input, theme)[frame];
  const position = getCasePositionsFromInput(input)[index];
  const progress = motion.ramp(
    frame,
    36,
    motion.scale(48),
    motion.travel.easing,
  );
  const expectedVisibility =
    motion.ramp(frame, 36, motion.whip) * (1 - motion.reveal(frame, 84));
  const x = position.mapX + (position.histogramX - position.mapX) * progress;
  const y =
    position.mapY +
    (position.histogramY - 6 - position.mapY) * progress -
    18 * Math.sin(progress * Math.PI);
  const lifted = pose.liftedByIndex.find((candidate) => {
    return candidate.index === index;
  });
  assert.ok(lifted, slot.slotId);
  assert.ok(
    Math.abs(x - lifted.x) < 1e-3 &&
      Math.abs(y - lifted.y) < 1e-3 &&
      Math.abs(expectedVisibility - pose.visibility) < 1e-3,
  );
  return { x, y: y + 4 };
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
      _getLiveSlotPose(input, source, slot, frame),
    );
  });
}

test("cluster epicurve link painted SVG spans match preflight across map, arc, and settled frames", () => {
  const source = fixtures.theme("figtreeStudio");
  stockContracts[preset].fixtures.forEach(({ input }) => {
    assert.equal(fixtures.report(preset, input, source).ok, true);
    [24, 52, 60, 88, 150].forEach((frame) => {
      _assertPaintedFrame(input, source, frame);
    });
  });

  const hiddenGuidesMarkup = fixtures.render(
    preset,
    { ...stockContracts[preset].defaultInput, showIdentityGuides: false },
    source,
    60,
  );
  assert.doesNotMatch(hiddenGuidesMarkup, /data-identity-guide=/);
});

test("cluster epicurve link admits and paints all twelve primary face and weight instances", () => {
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
      _assertPaintedFrame(input, source, 60);
    });
  });
});

test("cluster epicurve link rejects missing glyphs under curated faces while keeping built-in Classic admission", () => {
  const missingGlyphInput: Input = {
    ...stockContracts[preset].defaultInput,
    copy: {
      ...stockContracts[preset].defaultInput.copy,
      context: "Fictional review 界",
    },
  };
  PRIMARY_FONTS.forEach((font) => {
    const source = fixtures.theme(font);
    const report = fixtures.report(preset, missingGlyphInput, source);
    assert.equal(report.ok, false);
    assert.deepEqual(
      report.issues.map((issue) => {
        return `${issue.slotId}:${issue.reason}`;
      }),
      ["copy.context:unsupported-sequence"],
    );
    assert.throws(() => {
      return fixtures.render(preset, missingGlyphInput, source, 150);
    });
  });

  const classic = fixtures.classic();
  assert.equal(fixtures.report(preset, missingGlyphInput, classic).ok, true);
  assert.doesNotThrow(() => {
    return fixtures.render(preset, missingGlyphInput, classic, 150);
  });
});

test("ClusterCheckedFitLabel and ClusterCheckedRawText throw directly when isolated", () => {
  const base = stockContracts[preset].defaultInput;
  const fitFailInput: Input = {
    ...base,
    copy: { ...base.copy, unit: "Unit 界" },
  };
  const figtree = fixtures.theme("figtreeStudio");
  assert.deepEqual(
    fixtures.report(preset, fitFailInput, figtree).issues.map((issue) => {
      return issue.slotId;
    }),
    ["copy.unit"],
  );
  assert.throws(() => {
    return fixtures.renderDirect(preset, fitFailInput, figtree, 150);
  }, /copy\.unit/);

  const rawFailInput: Input = {
    ...stockContracts[preset].fixtures[2].input,
    investigationCaseIds: ["0", "11"],
  };
  const mono = fixtures.theme("jetbrainsMono");
  assert.deepEqual(
    [
      ...new Set(
        fixtures.report(preset, rawFailInput, mono).issues.map((issue) => {
          return issue.slotId;
        }),
      ),
    ],
    ["cases.11.lifted"],
  );
  assert.throws(() => {
    return fixtures.renderDirect(preset, rawFailInput, mono, 60);
  }, /cases\.11\.lifted/);
});
