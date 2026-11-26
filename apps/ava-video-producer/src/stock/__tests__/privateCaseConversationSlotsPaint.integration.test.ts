/** Private Case Conversation checked SVG paint parity across phases. */

import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { Motion } from "../../motion";
import { makeResolvedVideoThemeFromSource } from "../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import { makeVideoMotionFromTokens } from "../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import { VideoThemeProvider } from "../../videoTheme/VideoThemeProvider/VideoThemeProvider";
import { getStockTextLayoutFromSlot } from "../contracts/stockTextLayout/getStockTextLayoutFromSlot";
import { PrivateCaseCheckedLabel } from "../presets/PrivateCaseConversation/PrivateCaseCheckedLabel";
import { getPrivateCaseTimelineFromTheme } from "../presets/PrivateCaseConversation/PrivateCaseConversationTextGeometry";
import { StockTextSlotsContext } from "../primitives/StockTextSlotsContext";
import { stockContracts } from "../registry/stockContracts";
import { assertGeospatialSlotPaint } from "./geospatialSlotAssertions";
import { ParcelPopulationConversationWorksFixtures as fixtures } from "./ParcelPopulationConversationWorksFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type { Input } from "../presets/PrivateCaseConversation/PrivateCaseConversation.schema";

const preset = "private-case-conversation";
const PRIMARY_FONTS = ["figtreeStudio", "inter", "jetbrainsMono"] as const;
const PRIMARY_WEIGHTS = [400, 500, 600, 700] as const;

function _createClearInput(base: Readonly<Input>): Input {
  return {
    ...base,
    people: base.people.map((person) => {
      return person.role === "supporter" ? { ...person, label: "" } : person;
    }),
  };
}

function _assertPaintedFrame(
  input: Readonly<Input>,
  source: VideoThemeSource,
  frame: number,
): void {
  const markup = fixtures.render(preset, input, source, frame);
  const resolved = makeResolvedVideoThemeFromSource(source);
  const motion = makeVideoMotionFromTokens(resolved.semantic.motion);
  const pose = getPrivateCaseTimelineFromTheme(input, resolved)[frame];
  const liveTravel = motion.ramp(
    frame,
    44,
    motion.scale(40),
    motion.travel.easing,
  );
  const liveX = Motion.mix({ t: liveTravel, from: 330, to: 780 });
  const liveY =
    410 -
    12 * motion.ramp(frame, 36, motion.whip, motion.entrance.easing) +
    12 * motion.ramp(frame, 84, motion.whip, motion.entrance.easing);
  const liveClosure = motion.ramp(
    frame,
    86,
    motion.scale(22),
    motion.entrance.easing,
  );
  const liveWaiting = input.showWaitingSupporter
    ? 1
    : 1 - motion.reveal(frame, 84);
  assert.ok(Math.abs(liveX - pose.supporterX) < 1e-5);
  assert.ok(Math.abs(liveY - pose.supporterY) < 1e-5);
  assert.ok(Math.abs(liveClosure - pose.closure) < 1e-5);
  assert.ok(Math.abs(liveWaiting - pose.waitingOpacity) < 1e-5);
  fixtures.slots(preset, input, source).forEach((slot) => {
    const measured = getStockTextLayoutFromSlot(slot);
    assert.equal(measured.ok, true, slot.slotId);
    assertGeospatialSlotPaint(measured.value, markup);
  });
}

test("private case conversation painted SVG spans and pure timeline match live motion across phases", () => {
  const source = fixtures.theme("figtreeStudio");
  [
    _createClearInput(stockContracts[preset].defaultInput),
    _createClearInput(stockContracts[preset].fixtures[2].input),
    _createClearInput(stockContracts[preset].fixtures[3].input),
  ].forEach((input) => {
    const report = fixtures.report(preset, input, source);
    assert.equal(report.ok, true, JSON.stringify(report.issues));
    [20, 40, 64, 88, 150].forEach((frame) => {
      _assertPaintedFrame(input, source, frame);
    });
  });
});

test("private case conversation admits and paints all twelve primary face and weight instances", () => {
  const input = _createClearInput(stockContracts[preset].defaultInput);
  PRIMARY_FONTS.forEach((font) => {
    PRIMARY_WEIGHTS.forEach((weight) => {
      const source = fixtures.patchDataText({ font, weight });
      const report = fixtures.report(preset, input, source);
      assert.equal(
        report.ok,
        true,
        `${font}/${weight}:${JSON.stringify(report.issues)}`,
      );
      _assertPaintedFrame(input, source, 64);
    });
  });
});

test("private case conversation rejects missing glyphs under curated faces while keeping Classic", () => {
  const base = _createClearInput(stockContracts[preset].defaultInput);
  const missingGlyphInput: Input = {
    ...base,
    requestLabel: "Speak privately 界",
  };
  PRIMARY_FONTS.forEach((font) => {
    const source = fixtures.theme(font);
    const report = fixtures.report(preset, missingGlyphInput, source);
    assert.equal(report.ok, false);
    assert.ok(
      report.issues.some((issue) => {
        return (
          issue.slotId === "requestLabel" &&
          issue.reason === "unsupported-sequence"
        );
      }),
      `${font}:${JSON.stringify(report.issues)}`,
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

test("PrivateCaseCheckedLabel throws in isolation via renderDirect and rejects mismatched live text", () => {
  const source = fixtures.theme("inter");
  const base = _createClearInput(stockContracts[preset].defaultInput);
  const failingWaiting: Input = {
    ...base,
    copy: { ...base.copy, acknowledgement: "Waits 界" },
  };
  const report = fixtures.report(preset, failingWaiting, source);
  assert.deepEqual(
    report.issues.map((issue) => {
      return issue.slotId;
    }),
    ["copy.acknowledgement"],
  );
  assert.throws(() => {
    return fixtures.renderDirect(preset, failingWaiting, source, 150);
  }, /copy\.acknowledgement/);
  const slots = fixtures.slots(preset, base, source);
  assert.throws(() => {
    return renderToStaticMarkup(
      createElement(VideoThemeProvider, {
        source,
        element: "none",
        children: createElement(
          StockTextSlotsContext.Provider,
          { value: slots },
          createElement(
            "svg",
            null,
            createElement(PrivateCaseCheckedLabel, {
              slotId: "copy.hold",
              text: "Drifted copy",
            }),
          ),
        ),
      }),
    );
  }, /invalid-input slotContext/);
});
