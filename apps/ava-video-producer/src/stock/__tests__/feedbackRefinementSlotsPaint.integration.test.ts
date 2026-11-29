import assert from "node:assert/strict";
import test from "node:test";
/** Feedback Refinement painted SVG spans and twelve-instance coverage. */
import { propEq } from "@avandar/utils";
import { Motion } from "../../motion";
import { makeResolvedVideoThemeFromSource } from "../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import { makeVideoMotionFromTokens } from "../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import { getFeedbackStateFromInputAndFrame } from "../presets/FeedbackRefinement/getFeedbackStateFromInputAndFrame";
import { stockContracts } from "../registry/stockContracts";
import { getChartSource } from "./chartSlots.fixtures";
import { GeneralCaptionFixtures as fixtures } from "./GeneralCaptionFixtures";
import { GeneralFitTextFixtures } from "./GeneralFitTextFixtures";
import { assertGeospatialSlotPaint } from "./geospatialSlotAssertions";

const preset = "feedback-refinement";

function _getNotePose(
  frame: number,
  index: number,
  numRounds: number,
  motion: ReturnType<typeof makeVideoMotionFromTokens>,
): Readonly<{ x: number; y: number }> {
  const start = 32 + index * 56;
  const reviewAt = numRounds === 1 ? 62 : start + 20;
  const returnAt = numRounds === 1 ? 94 : start + 56;
  const outward = Motion.ramp({
    frame,
    at: start,
    dur: reviewAt - start,
    easing: motion.travel.easing,
  });
  const returning = Motion.ramp({
    frame,
    at: reviewAt,
    dur: returnAt - reviewAt,
    easing: motion.travel.easing,
  });
  const detach = Motion.ramp({
    frame,
    at: returnAt,
    dur: motion.scale(16),
    easing: motion.entrance.easing,
  });
  const draftX = 100 + 460 * (outward - returning);
  return {
    x: Motion.mix({ t: detach, from: draftX - 10, to: 80 + index * 410 }),
    y: Motion.mix({ t: detach, from: 350, to: 500 }),
  };
}

test("feedback refinement checked paint matches Node preflight for fixed and travelling slots", () => {
  const input = stockContracts[preset].fixtures.find(
    propEq("id", "dense"),
  )!.input;
  ["figtreeStudio", "inter", "jetbrainsMono"].forEach((font) => {
    const source = getChartSource(font);
    const theme = makeResolvedVideoThemeFromSource(source);
    const motion = makeVideoMotionFromTokens(theme.semantic.motion);
    const report = fixtures.report(preset, input, source);
    assert.equal(report.ok, true, JSON.stringify(report.issues));
    [0, 38, 70, 114, 150].forEach((frame) => {
      const markup = fixtures.render(preset, input, source, frame);
      [
        "artifactLabel",
        "roleLabels.author",
        "roleLabels.reviewer",
        "finalLabel",
      ].forEach((slotId) => {
        assertGeospatialSlotPaint(report.layouts[slotId], markup);
      });
      const state = getFeedbackStateFromInputAndFrame({ frame, input, motion });
      (["label", "draft", "revised"] as const).forEach((key) => {
        const layout = report.layouts[`rounds.${state.roundIndex}.${key}`];
        assertGeospatialSlotPaint(layout, markup, {
          x: state.x + layout.slot.x,
          y: layout.slot.y,
        });
      });
      input.rounds.forEach((_, index) => {
        const layout = report.layouts[`rounds.${index}.feedback`];
        const pose = _getNotePose(frame, index, input.rounds.length, motion);
        assertGeospatialSlotPaint(layout, markup, {
          x: pose.x + layout.slot.x,
          y: pose.y + layout.slot.y,
        });
      });
    });
  });
});

test("feedback refinement normalizes whitespace and hard breaks across all twelve primary face instances", () => {
  const base = stockContracts[preset].defaultInput;
  const input = {
    ...base,
    artifactLabel: "Sample\n  message",
    roleLabels: { author: "Lead\tauthor", reviewer: "Peer\nreview" },
    finalLabel: "Ready\tto share",
    showRoundLabels: true,
    rounds: [
      {
        label: "Pass\tA",
        draft: "Share\n  update",
        feedback: "Name\tthe next step",
        revised: "Review\n  draft",
      },
    ],
  };
  ["figtreeStudio", "inter", "jetbrainsMono"].forEach((font) => {
    ["400", "500", "600", "700"].forEach((weight) => {
      const source = GeneralFitTextFixtures.source(font, weight, 0.04);
      const report = fixtures.report(preset, input, source);
      assert.equal(
        report.ok,
        true,
        `${font}/${weight}:${JSON.stringify(report.issues)}`,
      );
      const artifact = report.layouts.artifactLabel;
      assert.ok(artifact.profile === "generic");
      assert.equal(artifact.style.font.fontId, font);
      assert.equal(artifact.style.font.weight, Number(weight));
      assert.equal(artifact.layout.lines[0].text, "SAMPLE MESSAGE");
      const markup = fixtures.render(preset, input, source, 150);
      assertGeospatialSlotPaint(artifact, markup);
      assertGeospatialSlotPaint(report.layouts["roleLabels.author"], markup);
      assertGeospatialSlotPaint(report.layouts.finalLabel, markup);
    });
  });
});
