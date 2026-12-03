import assert from "node:assert/strict";
import test from "node:test";
/** Checked Batch Release painted SVG spans and twelve-instance coverage. */
import { propEq } from "@avandar/utils";
import { Motion } from "../../motion";
import { makeResolvedVideoThemeFromSource } from "../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import { makeVideoMotionFromTokens } from "../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import { stockContracts } from "../registry/stockContracts";
import { getChartSource } from "./chartSlots.fixtures";
import { GeneralCaptionFixtures as fixtures } from "./GeneralCaptionFixtures";
import { GeneralFitTextFixtures } from "./GeneralFitTextFixtures";
import { assertGeospatialSlotPaint } from "./geospatialSlotAssertions";

const preset = "batch-release";

function _getEnvelopeX(
  frame: number,
  index: number,
  motion: ReturnType<typeof makeVideoMotionFromTokens>,
): number {
  const dispatchAt = index ? 128 : 82;
  const dispatchDuration = motion.scale(index ? 18 : 30);
  return Motion.mix({
    t: Motion.ramp({
      frame,
      at: dispatchAt,
      dur: dispatchDuration,
      easing: motion.travel.easing,
    }),
    from: 70,
    to: 560,
  });
}

function _getMemberPose(
  frame: number,
  batchIndex: number,
  itemIndex: number,
  numItems: number,
  envelopeX: number,
  envelopeY: number,
  motion: ReturnType<typeof makeVideoMotionFromTokens>,
): Readonly<{ x: number; y: number }> {
  const start = batchIndex ? 94 : 18;
  const completeAt = batchIndex ? 124 : 68;
  const settle = motion.scale(12);
  const arriveAt =
    start + (itemIndex * (completeAt - start - settle)) / (numItems - 1);
  const progress = Motion.ramp({
    frame,
    at: arriveAt,
    dur: settle,
    easing: motion.travel.easing,
  });
  return {
    x: envelopeX + 15 + itemIndex * 110,
    y: Motion.mix({ t: progress, from: envelopeY - 45, to: envelopeY + 62 }),
  };
}

test("batch release checked paint matches Node preflight for fixed and travelling slots", () => {
  const input = stockContracts[preset].fixtures.find(
    propEq("id", "dense"),
  )!.input;
  ["figtreeStudio", "inter", "jetbrainsMono"].forEach((font) => {
    const source = getChartSource(font);
    const theme = makeResolvedVideoThemeFromSource(source);
    const motion = makeVideoMotionFromTokens(theme.semantic.motion);
    const report = fixtures.report(preset, input, source);
    assert.equal(report.ok, true, JSON.stringify(report.issues));
    [0, 38, 85, 114, 150].forEach((frame) => {
      const markup = fixtures.render(preset, input, source, frame);
      ["intakeLabel", "destinationLabel", "boundaryLabel"].forEach((id) => {
        assertGeospatialSlotPaint(report.layouts[id], markup);
      });
      input.batches.forEach((batch, batchIndex) => {
        const envelopeX = _getEnvelopeX(frame, batchIndex, motion);
        const envelopeY = 210 + batchIndex * 200;
        const labelLayout = report.layouts[`batches.${batchIndex}.label`];
        assertGeospatialSlotPaint(labelLayout, markup, {
          x: envelopeX + labelLayout.slot.x,
          y: envelopeY + labelLayout.slot.y,
        });
        const releaseLayout =
          report.layouts[`batches.${batchIndex}.releaseLabel`];
        assertGeospatialSlotPaint(releaseLayout, markup, {
          x: envelopeX + releaseLayout.slot.x,
          y: envelopeY + releaseLayout.slot.y,
        });
        batch.items.forEach((_, itemIndex) => {
          const itemLayout =
            report.layouts[`batches.${batchIndex}.items.${itemIndex}.label`];
          const pose = _getMemberPose(
            frame,
            batchIndex,
            itemIndex,
            batch.items.length,
            envelopeX,
            envelopeY,
            motion,
          );
          assertGeospatialSlotPaint(itemLayout, markup, {
            x: pose.x + itemLayout.slot.x,
            y: pose.y + itemLayout.slot.y,
          });
        });
      });
    });
  });
});

test("batch release normalizes whitespace and hard breaks across all twelve primary face instances", () => {
  const base = stockContracts[preset].defaultInput;
  const input = {
    ...base,
    intakeLabel: "Arriving\n  items",
    boundaryLabel: "Dispatch\tnow",
    destinationLabel: "Ready\n  bundles",
    releaseLabel: "Group\tready",
    batches: [
      {
        ...base.batches[0],
        label: "Bundle\n  A",
        items: [
          { id: "a", label: "A\t1" },
          { id: "b", label: "B\n2" },
        ],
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
      const intake = report.layouts.intakeLabel;
      assert.ok(intake.profile === "generic");
      assert.equal(intake.style.font.fontId, font);
      assert.equal(intake.style.font.weight, Number(weight));
      assert.equal(intake.layout.lines[0].text, "ARRIVING ITEMS");
      const markup = fixtures.render(preset, input, source, 150);
      assertGeospatialSlotPaint(intake, markup);
      assertGeospatialSlotPaint(report.layouts.boundaryLabel, markup);
    });
  });
});
