/** Mobile Clinic Relocation SVG paint and pure timeline parity tests. */

import assert from "node:assert/strict";
import test from "node:test";
import { prop } from "@avandar/utils";
import { Motion } from "../../motion";
import { makeResolvedVideoThemeFromSource } from "../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import { makeVideoMotionFromTokens } from "../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import { getStockTextLayoutFromSlot } from "../contracts/stockTextLayout/getStockTextLayoutFromSlot";
import {
  getMobileClinicSitePoint,
  getMobileClinicTimelineFromTheme,
} from "../presets/MobileClinicRelocation/MobileClinicRelocationTextGeometry";
import { stockContracts } from "../registry/stockContracts";
import { assertGeospatialSlotPaint } from "./geospatialSlotAssertions";
import { SuppressionReconnectClinicRevisitsFixtures as fixtures } from "./SuppressionReconnectClinicRevisitsFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type { Input } from "../presets/MobileClinicRelocation/MobileClinicRelocation.schema";

const preset = "mobile-clinic-relocation";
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

function _assertMotionAgreement(
  input: Readonly<Input>,
  tempo: number,
  frame: number,
): void {
  const source = fixtures.patchTheme({
    patch: {
      other: {
        video: {
          atomic: { tempo: { selected: tempo } },
          semantic: { motion: { tempo: "$atomic.tempo.selected" } },
        },
      },
    },
  });
  const resolved = makeResolvedVideoThemeFromSource(source);
  const motion = makeVideoMotionFromTokens(resolved.semantic.motion);
  const pose = getMobileClinicTimelineFromTheme(input, resolved)[frame];
  const start = getMobileClinicSitePoint(input.sites[0]);
  const end = getMobileClinicSitePoint(input.sites[1]);
  const progress = motion.ramp(
    frame,
    50,
    motion.scale(46),
    motion.travel.easing,
  );
  const expectedX = Motion.mix({ t: progress, from: start.x, to: end.x });
  const expectedY = Motion.mix({ t: progress, from: start.y, to: end.y });
  const expectedAwning =
    1 -
    motion.ramp(frame, 41, motion.panel, motion.exit.easing) +
    motion.ramp(frame, 96, motion.scale(17), motion.entrance.easing);
  assert.ok(Math.abs(pose.x - expectedX) < 1e-3);
  assert.ok(Math.abs(pose.y - expectedY) < 1e-3);
  assert.ok(Math.abs(pose.awning - expectedAwning) < 1e-3);
}

test("mobile clinic relocation pure timeline agrees with makeVideoMotionFromTokens within 1e-3", () => {
  const input = stockContracts[preset].defaultInput;
  [0.8, 1, 1.5].forEach((tempo) => {
    [0, 45, 72, 102, 150].forEach((frame) => {
      _assertMotionAgreement(input, tempo, frame);
    });
  });
});

test("mobile clinic relocation painted SVG spans match preflight across frames, toggles, and Classic", () => {
  const input = stockContracts[preset].defaultInput;
  const source = fixtures.theme("figtreeStudio");
  assert.equal(fixtures.report(preset, input, source).ok, true);
  [30, 72, 150].forEach((frame) => {
    _assertPaintedFrame(input, source, frame);
  });
  const hiddenMarkup = fixtures.render(
    preset,
    { ...input, showSlotLedger: false },
    source,
    150,
  );
  assert.doesNotMatch(hiddenMarkup, /data-text-slot="ledger\.slots\.value"/);
  assert.doesNotMatch(hiddenMarkup, /data-text-slot="copy\.open"/);
  const classicSource = fixtures.classic();
  assert.equal(fixtures.report(preset, input, classicSource).ok, true);
  assert.doesNotThrow(() => {
    return fixtures.render(preset, input, classicSource, 150);
  });
});

test("mobile clinic relocation admits and paints all twelve primary face and weight instances", () => {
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

test("mobile clinic relocation checked paint components throw individually in direct render", () => {
  const base = stockContracts[preset].defaultInput;
  const source = fixtures.theme("figtreeStudio");
  const badHeading: Input = { ...base, sceneLabel: "Relocation 界" };
  assert.throws(() => {
    return fixtures.renderDirect(preset, badHeading, source, 150);
  }, /sceneLabel/);
  const badPerson: Input = {
    ...base,
    people: base.people.map((person, index) => {
      return index === 0 ? { ...person, label: "Person 界" } : person;
    }),
  };
  assert.deepEqual(
    fixtures.report(preset, badPerson, source).issues.map(prop("slotId")),
    ["people.0.label"],
  );
  assert.throws(() => {
    return fixtures.renderDirect(preset, badPerson, source, 150);
  }, /people\.0\.label/);
  const badLedgerCopy: Input = {
    ...base,
    copy: { ...base.copy, open: "Open 界" },
  };
  assert.throws(() => {
    return fixtures.renderDirect(preset, badLedgerCopy, source, 150);
  }, /copy\.open/);
});
