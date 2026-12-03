/** Shared Workshop Booking checked SVG paint parity across phases and faces. */

import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { Motion } from "../../motion";
import { makeResolvedVideoThemeFromSource } from "../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import { makeVideoMotionFromTokens } from "../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import { VideoThemeProvider } from "../../videoTheme/VideoThemeProvider/VideoThemeProvider";
import { getStockTextLayoutFromSlot } from "../contracts/stockTextLayout/getStockTextLayoutFromSlot";
import { getBookingFromFrame } from "../presets/SharedWorkshopBooking/getBookingFromFrame";
import { getWorkshopTimelineFromTheme } from "../presets/SharedWorkshopBooking/getSharedWorkshopBookingTextSlots/getWorkshopTimelineFromTheme";
import { SharedWorkshopCheckedLabel } from "../presets/SharedWorkshopBooking/SharedWorkshopCheckedLabel";
import { StockTextSlotsContext } from "../primitives/StockTextSlotsContext";
import { stockContracts } from "../registry/stockContracts";
import { assertGeospatialSlotPaint } from "./geospatialSlotAssertions";
import { SeedSchoolWorkshopShelterFixtures as fixtures } from "./SeedSchoolWorkshopShelterFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type { Input } from "../presets/SharedWorkshopBooking/SharedWorkshopBooking.schema";

const preset = "shared-workshop-booking";
const PRIMARY_FONTS = ["figtreeStudio", "inter", "jetbrainsMono"] as const;
const PRIMARY_WEIGHTS = [400, 500, 600, 700] as const;

type LiveRequestPosition = Readonly<{
  x: number;
  y: number;
  personX: number;
  personY: number;
}>;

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
): LiveRequestPosition[] {
  const resolved = makeResolvedVideoThemeFromSource(source);
  const motion = makeVideoMotionFromTokens(resolved.semantic.motion);
  const pose = getWorkshopTimelineFromTheme(input, resolved)[frame];
  return input.requests.map((_request, index) => {
    const live = getBookingFromFrame({ input, frame, index, motion });
    const expected = pose.requests[index];
    assert.ok(Math.abs(live.x - expected.x) < 1e-4);
    assert.ok(Math.abs(live.y - expected.y) < 1e-4);
    assert.ok(Math.abs(live.use - expected.use) < 1e-4);
    return {
      x: live.x,
      y: live.y,
      personX: Motion.mix({
        t: live.use,
        from: live.x + live.width / 2,
        to: 210,
      }),
      personY: Motion.mix({ t: live.use, from: live.y - 28, to: 380 }),
    };
  });
}

function _assertPaintedFrame(
  input: Readonly<Input>,
  source: VideoThemeSource,
  frame: number,
): void {
  const livePositions = _assertPoseParity(input, source, frame);
  const markup = fixtures.render(preset, input, source, frame);
  fixtures.slots(preset, input, source).forEach((slot) => {
    const measured = getStockTextLayoutFromSlot(slot);
    assert.equal(measured.ok, true, slot.slotId);
    const stripMatch = slot.slotId.match(/^requests\.(\d+)\.stripNumber$/);
    const personMatch = slot.slotId.match(/^requests\.(\d+)\.personNumber$/);
    const livePose = stripMatch
      ? {
          x: livePositions[Number(stripMatch[1])].x + 10,
          y: livePositions[Number(stripMatch[1])].y + 26,
        }
      : personMatch
        ? {
            x: livePositions[Number(personMatch[1])].personX - 28,
            y: livePositions[Number(personMatch[1])].personY - 18,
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
    fixtures.classic(),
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

test("shared-workshop-booking admits Classic, throws on isolated direct paint, and rejects live-text drift", () => {
  const base = stockContracts[preset].fixtures[4].input;
  const isolatedUnsupported: Input = {
    ...base,
    machine: { ...base.machine, label: "Shared lathe 界" },
  };
  assert.equal(
    fixtures.report(preset, isolatedUnsupported, fixtures.classic()).ok,
    true,
  );
  assert.doesNotThrow(() => {
    return fixtures.render(
      preset,
      isolatedUnsupported,
      fixtures.classic(),
      150,
    );
  });
  const source = fixtures.theme("figtreeStudio");
  assert.throws(() => {
    return fixtures.renderDirect(preset, isolatedUnsupported, source, 150);
  }, /machine\.label/);
  const declared = fixtures.slots(preset, base, source);
  assert.throws(() => {
    return renderToStaticMarkup(
      createElement(VideoThemeProvider, {
        source,
        element: "none",
        children: createElement(
          StockTextSlotsContext.Provider,
          { value: declared },
          createElement(
            "svg",
            null,
            createElement(SharedWorkshopCheckedLabel, {
              slotId: "labels.example",
              text: "Drifted live text",
            }),
          ),
        ),
      }),
    );
  }, /invalid-input slotContext/);
});
