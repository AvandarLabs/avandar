/** Shared Workshop Booking checked SVG paint parity across phases and faces. */

import assert from "node:assert/strict";
import test from "node:test";
import { makeResolvedVideoThemeFromSource } from "../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import { makeVideoMotionFromTokens } from "../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import { getStockTextLayoutFromSlot } from "../contracts/stockTextLayout/getStockTextLayoutFromSlot";
import { getBookingFromFrame } from "../presets/SharedWorkshopBooking/getBookingFromFrame";
import { getWorkshopTimelineFromTheme } from "../presets/SharedWorkshopBooking/SharedWorkshopBookingTextGeometry";
import { stockContracts } from "../registry/stockContracts";
import { assertGeospatialSlotPaint } from "./geospatialSlotAssertions";
import { SeedSchoolWorkshopShelterFixtures as fixtures } from "./SeedSchoolWorkshopShelterFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type { Input } from "../presets/SharedWorkshopBooking/SharedWorkshopBooking.schema";

const preset = "shared-workshop-booking";
const PRIMARY_FONTS = ["figtreeStudio", "inter", "jetbrainsMono"] as const;
const PRIMARY_WEIGHTS = [400, 500, 600, 700] as const;

function _createMovingClearInput(): Input {
  const base = stockContracts[preset].defaultInput;
  return {
    ...base,
    requests: [
      {
        id: "a",
        participant: "Demo maker A",
        requestedSlotId: "c",
        agreedSlotId: "c",
      },
      {
        id: "b",
        participant: "Demo maker B",
        requestedSlotId: "b",
        agreedSlotId: null,
      },
      {
        id: "c",
        participant: "Demo maker C",
        requestedSlotId: "b",
        agreedSlotId: null,
      },
    ],
    labels: { ...base.labels, unresolved: "Open" },
    showOriginalRequests: false,
    showUsageTurns: true,
  };
}

function _assertPoseParity(
  input: Readonly<Input>,
  source: VideoThemeSource,
  frame: number,
): ReturnType<typeof getWorkshopTimelineFromTheme>[number] {
  const resolved = makeResolvedVideoThemeFromSource(source);
  const motion = makeVideoMotionFromTokens(resolved.semantic.motion);
  const pose = getWorkshopTimelineFromTheme(input, resolved)[frame];
  input.requests.forEach((_request, index) => {
    const live = getBookingFromFrame({ input, frame, index, motion });
    const expected = pose.requests[index];
    assert.ok(Math.abs(live.x - expected.x) < 1e-5);
    assert.ok(Math.abs(live.y - expected.y) < 1e-5);
    assert.ok(Math.abs(live.use - expected.use) < 1e-5);
  });
  return pose;
}

function _assertPaintedFrame(
  input: Readonly<Input>,
  source: VideoThemeSource,
  frame: number,
): void {
  const pose = _assertPoseParity(input, source, frame);
  const markup = fixtures.render(preset, input, source, frame);
  fixtures.slots(preset, input, source).forEach((slot) => {
    const measured = getStockTextLayoutFromSlot(slot);
    assert.equal(measured.ok, true, slot.slotId);
    const stripMatch = slot.slotId.match(/^requests\.(\d+)\.stripNumber$/);
    const personMatch = slot.slotId.match(/^requests\.(\d+)\.personNumber$/);
    const livePose = stripMatch
      ? {
          x: pose.requests[Number(stripMatch[1])].x + 10,
          y: pose.requests[Number(stripMatch[1])].y + 26,
        }
      : personMatch
        ? {
            x: pose.requests[Number(personMatch[1])].personX - 28,
            y: pose.requests[Number(personMatch[1])].personY - 18,
          }
        : { x: slot.x, y: slot.y };
    assertGeospatialSlotPaint(measured.value, markup, livePose);
  });
}

test("shared-workshop-booking painted SVG spans and moving badge poses match preflight", () => {
  const source = fixtures.theme("figtreeStudio");
  const moving = _createMovingClearInput();
  assert.equal(fixtures.report(preset, moving, source).ok, true);
  [20, 86, 115, 150].forEach((frame) => {
    _assertPaintedFrame(moving, source, frame);
  });
  const unresolvedHidden = fixtures.render(
    preset,
    stockContracts[preset].defaultInput,
    fixtures.theme("arial"),
    150,
  );
  assert.doesNotMatch(unresolvedHidden, /Still to agree/);
});

test("shared-workshop-booking admits and paints all twelve primary face and weight instances", () => {
  const unresolved = stockContracts[preset].fixtures[4].input;
  PRIMARY_FONTS.forEach((font) => {
    PRIMARY_WEIGHTS.forEach((weight) => {
      const source = fixtures.patchDataText({ font, weight });
      assert.equal(fixtures.report(preset, unresolved, source).ok, true);
      _assertPaintedFrame(unresolved, source, 150);
    });
  });
});

test("shared-workshop-booking rejects unsupported glyphs under curated faces while keeping Classic paint", () => {
  const missingGlyph: Input = {
    ...stockContracts[preset].fixtures[4].input,
    machine: {
      ...stockContracts[preset].fixtures[4].input.machine,
      label: "Shared lathe 界",
    },
  };
  PRIMARY_FONTS.forEach((font) => {
    const source = fixtures.theme(font);
    const report = fixtures.report(preset, missingGlyph, source);
    assert.equal(report.ok, false);
    assert.ok(
      report.issues.some((issue) => {
        return (
          issue.slotId === "machine.label" &&
          issue.reason === "unsupported-sequence"
        );
      }),
    );
    assert.throws(() => {
      return fixtures.render(preset, missingGlyph, source, 150);
    });
  });
  const classicTheme = fixtures.theme("arial");
  assert.equal(fixtures.report(preset, missingGlyph, classicTheme).ok, true);
  assert.doesNotThrow(() => {
    return fixtures.render(preset, missingGlyph, classicTheme, 150);
  });
});
