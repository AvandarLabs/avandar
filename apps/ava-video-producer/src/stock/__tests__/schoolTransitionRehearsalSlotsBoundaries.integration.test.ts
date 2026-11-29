/** School Transition Rehearsal face, guide, corner, and clearance bounds. */

import assert from "node:assert/strict";
import test from "node:test";
import { propEq } from "@avandar/utils";
import { getTextFitReportFromContent } from "../contracts/stockTextLayout/getTextFitReportFromContent";
import { getRehearsalClearanceRelations } from "../presets/SchoolTransitionRehearsal/getSchoolTransitionRehearsalTextSlots/getRehearsalClearanceRelations";
import {
  STOCK_TEXT_CANVAS,
  withStockTextClearance,
} from "../primitives/stockTextSlots";
import { stockContracts } from "../registry/stockContracts";
import { SeedSchoolWorkshopShelterFixtures as fixtures } from "./SeedSchoolWorkshopShelterFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type {
  StockTextRectangle,
  TextFitReport,
  TextSlot,
} from "../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../presets/SchoolTransitionRehearsal/SchoolTransitionRehearsal.schema";

const preset = "school-transition-rehearsal";

function _createClearInput(): Input {
  const base = stockContracts[preset].defaultInput;
  return {
    ...base,
    finalStepSupport: "alongside",
    stops: [{ ...base.stops[0], actionLabel: "Try" }, base.stops[1]],
  };
}

function _hasIssue(
  report: TextFitReport,
  slotId: string,
  reason: string,
): boolean {
  return report.issues.some((issue) => {
    return issue.slotId === slotId && issue.reason === reason;
  });
}

function _getBounds(
  input: Input,
  source: VideoThemeSource,
  slotId: string,
): StockTextRectangle {
  const slot = fixtures.slots(preset, input, source).find((candidate) => {
    return candidate.slotId === slotId;
  });
  assert.ok(slot?.availableBounds, slotId);
  return slot.availableBounds;
}

function _patchCornerScale(scale: number): VideoThemeSource {
  return fixtures.patchTheme({
    font: "figtreeStudio",
    patch: {
      other: {
        video: {
          atomic: { multiplier: { selected: scale } },
          semantic: { corner: { scale: "$atomic.multiplier.selected" } },
        },
      },
    },
  });
}

function _patchExtremeOverflowTheme(): VideoThemeSource {
  return fixtures.patchTheme({
    font: "inter",
    lineHeight: 5,
    patch: {
      lineHeights: { selected: "5" },
      other: {
        video: {
          atomic: {
            letterSpacing: { selected: 0.4 },
            strokeWidth: { extreme: 12 },
            multiplier: { extreme: 3 },
          },
          semantic: {
            stroke: {
              default: "$atomic.strokeWidth.extreme",
              emphasis: "$atomic.strokeWidth.extreme",
              scale: "$atomic.multiplier.extreme",
            },
            corner: { scale: "$atomic.multiplier.extreme" },
            text: {
              graphic: {
                data: {
                  family: "$atomic.fontFamily.selected",
                  size: "$fontSizes.3xs",
                  weight: "$atomic.fontWeight.bold",
                  lineHeight: "$lineHeights.selected",
                  letterSpacing: "$atomic.letterSpacing.selected",
                  stroke: "$atomic.strokeWidth.extreme",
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

function _checkWhitespaceChoiceCollision(
  input: Input,
  source: VideoThemeSource,
): TextFitReport {
  const peerSlots: TextSlot[] = fixtures
    .slots(preset, input, source)
    .map((slot) => {
      return {
        ...slot,
        y: slot.slotId === "stops.0.label" ? 95 : slot.y,
        availableBounds: STOCK_TEXT_CANVAS,
      };
    });
  return getTextFitReportFromContent({
    item: preset,
    revision: 0,
    slots: withStockTextClearance(
      peerSlots,
      getRehearsalClearanceRelations(input),
    ),
  });
}

test("school-transition-rehearsal admits JetBrains Mono and rejects Inter above the locker roof", () => {
  const base = _createClearInput();
  const boundaryInput: Input = {
    ...base,
    stops: [{ ...base.stops[0], label: "W".repeat(24) }, base.stops[1]],
  };
  const monoSource = fixtures.patchDataText({
    font: "jetbrainsMono",
    lineHeight: 3.3,
    weight: 700,
  });
  const interSource = fixtures.patchDataText({
    font: "inter",
    lineHeight: 3.3,
    weight: 700,
  });
  assert.equal(fixtures.report(preset, boundaryInput, monoSource).ok, true);
  assert.doesNotThrow(() => {
    return fixtures.render(preset, boundaryInput, monoSource, 150);
  });
  const interReport = fixtures.report(preset, boundaryInput, interSource);
  assert.equal(interReport.ok, false);
  assert.ok(_hasIssue(interReport, "stops.0.label", "height-overflow"));
  assert.throws(() => {
    return fixtures.render(preset, boundaryInput, interSource, 150);
  }, /stops\.0\.label/);
});

test("school-transition-rehearsal detects companion guide collision on stands-back while alongside clears", () => {
  const clearAlongside = _createClearInput();
  const standsBack: Input = {
    ...clearAlongside,
    finalStepSupport: "stands-back",
  };
  const source = fixtures.theme("figtreeStudio");
  assert.equal(fixtures.report(preset, clearAlongside, source).ok, true);
  const standsBackReport = fixtures.report(preset, standsBack, source);
  assert.equal(standsBackReport.ok, false);
  assert.ok(
    _hasIssue(standsBackReport, "stops.0.actionLabel", "word-overflow"),
  );
});

test("school-transition-rehearsal tightens practice-strip bounds for rounded corner scale", () => {
  const clearInput = _createClearInput();
  const square = _getBounds(
    clearInput,
    _patchCornerScale(0),
    "stops.0.actionLabel",
  );
  const rounded = _getBounds(
    clearInput,
    _patchCornerScale(3),
    "stops.0.actionLabel",
  );
  assert.ok(
    rounded.x > square.x,
    `expected rounded corner inset > ${square.x}, got ${rounded.x}`,
  );
});

test("school-transition-rehearsal skips whitespace choice transitively across both peers", () => {
  const base = _createClearInput();
  const style = fixtures.patchDataText({
    font: "inter",
    lineHeight: 2.2,
    weight: 700,
  });
  const pairedInput: Input = {
    ...base,
    showPracticeStrip: false,
    labels: { ...base.labels, setting: "W".repeat(30), choice: " " },
    stops: [{ ...base.stops[0], label: "Locker" }, base.stops[1]],
  };
  const openInput: Input = {
    ...pairedInput,
    stops: [{ ...base.stops[0], label: " " }, base.stops[1]],
  };
  assert.equal(fixtures.report(preset, pairedInput, style).ok, true);
  const openSetting = _getBounds(openInput, style, "labels.setting");
  const pairedSetting = _getBounds(pairedInput, style, "labels.setting");
  assert.ok(
    pairedSetting.y + pairedSetting.height < openSetting.y + openSetting.height,
  );
  const colliding = _checkWhitespaceChoiceCollision(pairedInput, style);
  assert.equal(colliding.ok, false);
  assert.ok(_hasIssue(colliding, "labels.setting", "height-overflow"));
  assert.ok(_hasIssue(colliding, "stops.0.label", "height-overflow"));
});

test("school-transition-rehearsal clamps extreme post-clearance bounds without emitting invalid-input", () => {
  const extremeSource = _patchExtremeOverflowTheme();
  [stockContracts[preset].defaultInput, _createClearInput()].forEach(
    (input) => {
      const slots = fixtures.slots(preset, input, extremeSource);
      assert.ok(
        slots.every((slot) => {
          return (
            slot.availableBounds === undefined ||
            (slot.availableBounds.width >= 0.01 &&
              slot.availableBounds.height >= 0.01)
          );
        }),
      );
      const report = fixtures.report(preset, input, extremeSource);
      assert.equal(report.ok, false);
      assert.deepEqual(
        report.issues.filter(propEq("reason", "invalid-input")),
        [],
      );
    },
  );
});
