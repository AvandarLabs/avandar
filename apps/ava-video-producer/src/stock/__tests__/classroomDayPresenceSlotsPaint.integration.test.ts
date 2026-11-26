/** Classroom Day Presence checked SVG paint and reveal-timeline parity. */

import assert from "node:assert/strict";
import test from "node:test";
import { makeResolvedVideoThemeFromSource } from "../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import { makeVideoMotionFromTokens } from "../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import { getStockTextLayoutFromSlot } from "../contracts/stockTextLayout/getStockTextLayoutFromSlot";
import { getClassroomTimelineFromTheme } from "../presets/ClassroomDayPresence/ClassroomDayPresenceTextGeometry";
import { stockContracts } from "../registry/stockContracts";
import { ChosenClassroomClusterColdChainFixtures as fixtures } from "./ChosenClassroomClusterColdChainFixtures";
import { assertGeospatialSlotPaint } from "./geospatialSlotAssertions";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type { Input } from "../presets/ClassroomDayPresence/ClassroomDayPresence.schema";

const preset = "classroom-day-presence";
const PRIMARY_FONTS = ["figtreeStudio", "inter", "jetbrainsMono"] as const;
const PRIMARY_WEIGHTS = [400, 500, 600, 700] as const;

function _getTotalTextForDay(
  input: Readonly<Input>,
  activeIndex: number,
  key: string,
): string {
  if (key === "roster") {
    return String(input.learners.length);
  }
  const count = input.days[activeIndex].records.filter((record) => {
    return record.state === key;
  }).length;
  return key === "present"
    ? `${count} / ${input.learners.length}`
    : String(count);
}

function _assertTimelineMatchesMotion(
  input: Readonly<Input>,
  source: VideoThemeSource,
  frame: number,
): void {
  const theme = makeResolvedVideoThemeFromSource(source);
  const motion = makeVideoMotionFromTokens(theme.semantic.motion);
  const pose = getClassroomTimelineFromTheme(input, theme)[frame];
  const activeIndex =
    input.days.length === 3 && frame >= 98 ? 2 : frame >= 52 ? 1 : 0;
  const expectedTransition = activeIndex
    ? motion.reveal(frame, activeIndex === 1 ? 52 : 98)
    : 1;
  assert.equal(pose.activeIndex, activeIndex);
  assert.ok(
    Math.abs(expectedTransition - pose.transition) < 1e-5,
    `transition@${frame}`,
  );
}

function _assertPaintedFrame(
  input: Readonly<Input>,
  source: VideoThemeSource,
  frame: number,
): void {
  const theme = makeResolvedVideoThemeFromSource(source);
  const pose = getClassroomTimelineFromTheme(input, theme)[frame];
  const markup = fixtures.render(preset, input, source, frame);
  fixtures.slots(preset, input, source).forEach((slot) => {
    const unknownMatch = slot.slotId.match(/^learners\.(\d+)\.unknown$/);
    if (unknownMatch && pose.unknownByLearner[Number(unknownMatch[1])] <= 0) {
      assert.doesNotMatch(
        markup,
        new RegExp(`data-text-slot="${slot.slotId.replaceAll(".", "\\.")}"`),
      );
      return;
    }
    const activeSlot = slot.slotId.startsWith("totals.")
      ? {
          ...slot,
          text: _getTotalTextForDay(
            input,
            pose.activeIndex,
            slot.slotId.slice("totals.".length),
          ),
        }
      : slot;
    const measured = getStockTextLayoutFromSlot(activeSlot);
    assert.equal(measured.ok, true, slot.slotId);
    assertGeospatialSlotPaint(measured.value, markup);
  });
}

function _patchBodyGlow(): VideoThemeSource {
  return fixtures.patchTheme({
    patch: {
      other: {
        video: {
          semantic: {
            text: {
              graphic: {
                body: {
                  family: "$atomic.fontFamily.selected",
                  size: "$fontSizes.2xl",
                  weight: "$atomic.fontWeight.regular",
                  lineHeight: "$lineHeights.selected",
                  color: "$color.text",
                  glow: "$effect.halo",
                },
              },
            },
          },
        },
      },
    },
  });
}

test("classroom day presence timeline matches makeVideoMotionFromTokens and painted SVG matches preflight", () => {
  const source = fixtures.theme("figtreeStudio");
  [
    stockContracts[preset].defaultInput,
    stockContracts[preset].fixtures[1].input,
    stockContracts[preset].fixtures[3].input,
  ].forEach((input) => {
    assert.equal(fixtures.report(preset, input, source).ok, true);
    [24, 56, 76, 104, 150].forEach((frame) => {
      _assertTimelineMatchesMotion(input, source, frame);
    });
    [24, 76, 150].forEach((frame) => {
      _assertPaintedFrame(input, source, frame);
    });
  });

  const hiddenMarkup = fixtures.render(
    preset,
    stockContracts[preset].fixtures[1].input,
    source,
    150,
  );
  assert.doesNotMatch(
    hiddenMarkup,
    /data-text-slot="learners\.0\.impressions\.0"/,
  );
});

test("classroom day presence admits and paints all twelve primary face and weight instances", () => {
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

test("classroom day presence rejects missing glyphs under curated faces while keeping built-in Classic admission", () => {
  const missingGlyphInput: Input = {
    ...stockContracts[preset].defaultInput,
    caption: "Fictional roster 界",
  };
  PRIMARY_FONTS.forEach((font) => {
    const source = fixtures.theme(font);
    const report = fixtures.report(preset, missingGlyphInput, source);
    assert.equal(report.ok, false);
    assert.deepEqual(
      report.issues.map((issue) => {
        return `${issue.slotId}:${issue.reason}`;
      }),
      ["caption:unsupported-sequence"],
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

test("ClassroomDayPresenceCheckedLabel and ClassroomDayPresenceCheckedText throw directly when isolated", () => {
  const base = stockContracts[preset].defaultInput;
  const labelFailInput: Input = {
    ...base,
    labels: { ...base.labels, roster: "Roster 界" },
  };
  const source = fixtures.theme("figtreeStudio");
  assert.deepEqual(
    fixtures.report(preset, labelFailInput, source).issues.map((issue) => {
      return issue.slotId;
    }),
    ["labels.roster"],
  );
  assert.throws(() => {
    return fixtures.renderDirect(preset, labelFailInput, source, 150);
  }, /labels\.roster/);

  const bodyGlow = _patchBodyGlow();
  assert.deepEqual(
    fixtures.report(preset, base, bodyGlow).issues.map((issue) => {
      return issue.slotId;
    }),
    ["learners.3.unknown"],
  );
  assert.throws(() => {
    return fixtures.renderDirect(preset, base, bodyGlow, 150);
  }, /learners\.3\.unknown/);
});
