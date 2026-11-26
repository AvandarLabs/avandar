/** Chosen Service Access checked SVG paint and motion-timeline parity. */

import assert from "node:assert/strict";
import test from "node:test";
import { propEq } from "@avandar/utils";
import { makeResolvedVideoThemeFromSource } from "../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import { makeVideoMotionFromTokens } from "../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import { getStockTextLayoutFromSlot } from "../contracts/stockTextLayout/getStockTextLayoutFromSlot";
import {
  getServiceAccessTimelineFromTheme,
  getServiceAccessXFromIndex,
} from "../presets/ChosenServiceAccess/ChosenServiceAccessTextGeometry";
import { stockContracts } from "../registry/stockContracts";
import { ChosenClassroomClusterColdChainFixtures as fixtures } from "./ChosenClassroomClusterColdChainFixtures";
import { assertGeospatialSlotPaint } from "./geospatialSlotAssertions";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type { Input } from "../presets/ChosenServiceAccess/ChosenServiceAccess.schema";

const preset = "chosen-service-access";
const PRIMARY_FONTS = ["figtreeStudio", "inter", "jetbrainsMono"] as const;
const PRIMARY_WEIGHTS = [400, 500, 600, 700] as const;

function _assertTimelineMatchesMotion(
  input: Readonly<Input>,
  source: VideoThemeSource,
  frame: number,
): void {
  const theme = makeResolvedVideoThemeFromSource(source);
  const motion = makeVideoMotionFromTokens(theme.semantic.motion);
  const pose = getServiceAccessTimelineFromTheme(input, theme)[frame];
  const chosenIndex = input.services.findIndex(
    propEq("id", input.chosenServiceId),
  );
  const doorX = getServiceAccessXFromIndex(chosenIndex, input.services.length);
  const change = motion.ramp(frame, 44, motion.scale(32), motion.travel.easing);
  const approach = motion.ramp(
    frame,
    78,
    motion.scale(20),
    motion.travel.easing,
  );
  const entry = motion.ramp(frame, 98, motion.scale(22), motion.travel.easing);
  const expectedX =
    frame < 98 ? 60 + (doorX - 100 - 60) * approach : doorX - 100 + 100 * entry;
  assert.ok(Math.abs(change - pose.change) < 1e-5, `change@${frame}`);
  assert.ok(
    Math.abs(expectedX - pose.participantX) < 1e-5,
    `participantX@${frame}`,
  );
}

function _assertPaintedFrame(
  input: Readonly<Input>,
  source: VideoThemeSource,
  frame: number,
): void {
  const markup = fixtures.render(preset, input, source, frame);
  const showChoice = input.showChoiceLabel && frame >= 30;
  fixtures.slots(preset, input, source).forEach((slot) => {
    if (slot.slotId === "labels.choice" && !showChoice) {
      assert.doesNotMatch(markup, /data-text-slot="labels\.choice"/);
      return;
    }
    const measured = getStockTextLayoutFromSlot(slot);
    assert.equal(measured.ok, true, slot.slotId);
    assertGeospatialSlotPaint(measured.value, markup);
  });
}

test("chosen service access timeline matches makeVideoMotionFromTokens and painted SVG matches preflight", () => {
  const source = fixtures.theme("figtreeStudio");
  stockContracts[preset].fixtures.forEach(({ input }) => {
    assert.equal(fixtures.report(preset, input, source).ok, true);
    [18, 36, 56, 88, 108, 150].forEach((frame) => {
      _assertTimelineMatchesMotion(input, source, frame);
    });
    [18, 60, 150].forEach((frame) => {
      _assertPaintedFrame(input, source, frame);
    });
  });

  const hiddenMarkup = fixtures.render(
    preset,
    stockContracts[preset].fixtures[3].input,
    source,
    150,
  );
  assert.doesNotMatch(hiddenMarkup, /data-text-slot="labels\.choice"/);
});

test("chosen service access admits and paints all twelve primary face and weight instances", () => {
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

test("chosen service access rejects missing glyphs under curated faces while keeping built-in Classic admission", () => {
  const missingGlyphInput: Input = {
    ...stockContracts[preset].defaultInput,
    scenarioCaption: "Fictional access 界",
  };
  PRIMARY_FONTS.forEach((font) => {
    const source = fixtures.theme(font);
    const report = fixtures.report(preset, missingGlyphInput, source);
    assert.equal(report.ok, false);
    assert.deepEqual(
      report.issues.map((issue) => {
        return `${issue.slotId}:${issue.reason}`;
      }),
      ["scenarioCaption:unsupported-sequence"],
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

test("ChosenServiceAccessCheckedLabel throws directly when its own slot fails", () => {
  const failingCaptionInput: Input = {
    ...stockContracts[preset].defaultInput,
    scenarioCaption: "Fictional access 界",
  };
  const source = fixtures.theme("figtreeStudio");
  const report = fixtures.report(preset, failingCaptionInput, source);
  assert.deepEqual(
    report.issues.map((issue) => {
      return issue.slotId;
    }),
    ["scenarioCaption"],
  );
  assert.throws(() => {
    return fixtures.renderDirect(preset, failingCaptionInput, source, 150);
  }, /scenarioCaption/);
});
