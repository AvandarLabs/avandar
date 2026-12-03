/** Missed Visit Reconnect SVG paint and pure timeline parity tests. */

import assert from "node:assert/strict";
import test from "node:test";
import { propEq } from "@avandar/utils";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { Motion } from "../../motion";
import { makeResolvedVideoThemeFromSource } from "../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import { makeVideoMotionFromTokens } from "../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import { VideoThemeProvider } from "../../videoTheme/VideoThemeProvider/VideoThemeProvider";
import { getStockTextLayoutFromSlot } from "../contracts/stockTextLayout/getStockTextLayoutFromSlot";
import { CheckedReconnectLabelText } from "../presets/MissedVisitReconnect/CheckedReconnectLabelText";
import { getMissedVisitTimelineFromTheme } from "../presets/MissedVisitReconnect/MissedVisitReconnectTextGeometry";
import { StockTextSlotsContext } from "../primitives/StockTextSlotsContext";
import { stockContracts } from "../registry/stockContracts";
import { assertGeospatialSlotPaint } from "./geospatialSlotAssertions";
import { SuppressionReconnectClinicRevisitsFixtures as fixtures } from "./SuppressionReconnectClinicRevisitsFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type { Input } from "../presets/MissedVisitReconnect/MissedVisitReconnect.schema";

const preset = "missed-visit-reconnect";
const PRIMARY_FONTS = ["figtreeStudio", "inter", "jetbrainsMono"] as const;
const PRIMARY_WEIGHTS = [400, 500, 600, 700] as const;

function _assertPaintedFrame(
  input: Readonly<Input>,
  source: VideoThemeSource,
  frame: number,
): void {
  const markup = fixtures.render(preset, input, source, frame);
  fixtures.slots(preset, input, source).forEach((slot) => {
    const measured = getStockTextLayoutFromSlot(slot);
    assert.equal(measured.ok, true, slot.slotId);
    assertGeospatialSlotPaint(measured.value, markup);
  });
}

function _patchTempoSource(tempo: number): VideoThemeSource {
  return fixtures.patchTheme({
    patch: {
      other: {
        video: {
          atomic: { tempo: { selected: tempo } },
          semantic: { motion: { tempo: "$atomic.tempo.selected" } },
        },
      },
    },
  });
}

function _patchLabelRoleLineOverlap(): VideoThemeSource {
  return fixtures.patchTheme({
    font: "jetbrainsMono",
    lineHeight: 1.5,
    patch: {
      lineHeights: { tight: "1.1" },
      other: {
        video: {
          semantic: {
            text: {
              graphic: {
                label: {
                  family: "$atomic.fontFamily.selected",
                  size: "$fontSizes.md",
                  weight: "$atomic.fontWeight.regular",
                  lineHeight: "$lineHeights.tight",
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

function _assertMotionAgreement(
  input: Readonly<Input>,
  tempo: number,
  frame: number,
): void {
  const resolved = makeResolvedVideoThemeFromSource(_patchTempoSource(tempo));
  const motion = makeVideoMotionFromTokens(resolved.semantic.motion);
  const pose = getMissedVisitTimelineFromTheme(input, resolved)[frame];
  const expectedWorkerY = input.cases.reduce((position, _item, index) => {
    return Motion.mix({
      t: motion.ramp(
        frame,
        39 + index * motion.scaleStagger(9),
        motion.scale(7),
        motion.travel.easing,
      ),
      from: position,
      to: 160 + index * 48,
    });
  }, 160);
  const attendedX = Motion.mix({
    t: motion.ramp(frame, 91, motion.sheet, motion.travel.easing),
    from: 240,
    to: 830,
  });
  const bookedX = Motion.mix({
    t: motion.ramp(
      frame,
      79 + motion.stagger.list,
      motion.scale(14),
      motion.entrance.easing,
    ),
    from: 310,
    to: 560,
  });
  assert.ok(Math.abs(pose.workerY - expectedWorkerY) < 1e-3);
  assert.ok(Math.abs(pose.returningPersonX[0] - attendedX) < 1e-3);
  assert.ok(Math.abs((pose.bookingTabX[1] ?? 0) - bookedX) < 1e-3);
}

test("missed visit reconnect pure timeline agrees with makeVideoMotionFromTokens within 1e-3", () => {
  const input = stockContracts[preset].defaultInput;
  [0.8, 1, 1.5].forEach((tempo) => {
    [0, 42, 84, 96, 108, 150].forEach((frame) => {
      _assertMotionAgreement(input, tempo, frame);
    });
  });
});

test("missed visit reconnect painted SVG spans match preflight across frames, toggles, and Classic", () => {
  const input = stockContracts[preset].defaultInput;
  const source = fixtures.theme("figtreeStudio");
  assert.equal(fixtures.report(preset, input, source).ok, true);
  [30, 96, 150].forEach((frame) => {
    _assertPaintedFrame(input, source, frame);
  });
  const toggled = {
    ...input,
    showOutcomeLedger: false,
    showAttemptCount: false,
  };
  const hiddenMarkup = fixtures.render(preset, toggled, source, 150);
  assert.doesNotMatch(hiddenMarkup, /data-text-slot="outcomes\./);
  assert.doesNotMatch(hiddenMarkup, /data-text-slot="ledger\.attemptTotal"/);
  const classicSource = fixtures.classic();
  assert.equal(fixtures.report(preset, input, classicSource).ok, true);
  assert.doesNotThrow(() => {
    return fixtures.render(preset, input, classicSource, 150);
  });
});

test("missed visit reconnect admits and paints all twelve primary face and weight instances", () => {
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

test("missed visit reconnect checked paint components throw individually in direct render", () => {
  const base = stockContracts[preset].defaultInput;
  const source = fixtures.theme("figtreeStudio");
  const missingScene: Input = { ...base, sceneLabel: "Reconnect 界" };
  assert.throws(() => {
    return fixtures.renderDirect(preset, missingScene, source, 150);
  }, /sceneLabel/);
  const tightLabel = _patchLabelRoleLineOverlap();
  const labelReport = fixtures.report(preset, base, tightLabel);
  assert.equal(labelReport.ok, false);
  assert.ok(
    labelReport.issues.every(propEq("tokenPath", "text.graphic.label")),
    JSON.stringify(labelReport.issues),
  );
  assert.throws(() => {
    return fixtures.renderDirect(preset, base, tightLabel, 150);
  }, /outcomes\.unreached\.count/);
  const declaredSlots = fixtures.slots(preset, base, source);
  const mismatchedLabel = createElement(CheckedReconnectLabelText, {
    slotId: "ledger.groupTotal",
    x: 440,
    y: 562,
    children: "999",
  });
  const mismatchedTree = createElement(VideoThemeProvider, {
    source,
    children: createElement(
      StockTextSlotsContext.Provider,
      { value: declaredSlots },
      createElement("svg", null, mismatchedLabel),
    ),
  });
  assert.throws(() => {
    return renderToStaticMarkup(mismatchedTree);
  }, /missed-visit-reconnect\/ledger\.groupTotal: invalid-input slotContext/);
});
