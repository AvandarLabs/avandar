/** Shared Workshop Booking face, machine, ghost, and clearance bounds. */

import assert from "node:assert/strict";
import test from "node:test";
import { propEq } from "@avandar/utils";
import { getTextFitReportFromContent } from "../contracts/stockTextLayout/getTextFitReportFromContent";
import { getWorkshopClearanceRelations } from "../presets/SharedWorkshopBooking/getSharedWorkshopBookingTextSlots/getWorkshopClearanceRelations";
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
import type { Input } from "../presets/SharedWorkshopBooking/SharedWorkshopBooking.schema";

const preset = "shared-workshop-booking";

function _createUnresolvedInput(): Input {
  return stockContracts[preset].fixtures[4].input;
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

function _patchStrokeScale(scale: number): VideoThemeSource {
  return fixtures.patchTheme({
    font: "figtreeStudio",
    patch: {
      other: {
        video: {
          atomic: { multiplier: { selected: scale } },
          semantic: { stroke: { scale: "$atomic.multiplier.selected" } },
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
              outline: "$atomic.strokeWidth.extreme",
              scale: "$atomic.multiplier.extreme",
            },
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

function _checkWhitespaceParticipantCollision(
  input: Input,
  source: VideoThemeSource,
): TextFitReport {
  const peerSlots: TextSlot[] = fixtures
    .slots(preset, input, source)
    .map((slot) => {
      return {
        ...slot,
        y: slot.slotId === "requests.2.participant" ? 145 : slot.y,
        availableBounds: STOCK_TEXT_CANVAS,
      };
    });
  return getTextFitReportFromContent({
    item: preset,
    revision: 0,
    slots: withStockTextClearance(
      peerSlots,
      getWorkshopClearanceRelations(input),
    ),
  });
}

test("shared-workshop-booking admits JetBrains Mono and rejects Inter above the sewing machine", () => {
  const base = _createUnresolvedInput();
  const boundaryInput: Input = {
    ...base,
    labels: { ...base.labels, agreed: "W".repeat(24) },
  };
  const monoSource = fixtures.patchDataText({
    font: "jetbrainsMono",
    lineHeight: 3.2,
    weight: 700,
  });
  const interSource = fixtures.patchDataText({
    font: "inter",
    lineHeight: 3.2,
    weight: 700,
  });
  assert.equal(fixtures.report(preset, boundaryInput, monoSource).ok, true);
  assert.doesNotThrow(() => {
    return fixtures.render(preset, boundaryInput, monoSource, 150);
  });
  const interReport = fixtures.report(preset, boundaryInput, interSource);
  assert.equal(interReport.ok, false);
  assert.ok(_hasIssue(interReport, "labels.agreed", "height-overflow"));
  assert.throws(() => {
    return fixtures.render(preset, boundaryInput, interSource, 150);
  }, /labels\.agreed/);
});

test("shared-workshop-booking distinguishes sewing-machine top from lower workbench profile", () => {
  const base = _createUnresolvedInput();
  const sewingInput: Input = {
    ...base,
    machine: { ...base.machine, kind: "sewing-machine" },
    labels: { ...base.labels, agreed: "W".repeat(24) },
  };
  const workbenchInput: Input = {
    ...sewingInput,
    machine: { ...sewingInput.machine, kind: "workbench" },
  };
  const interTall = fixtures.patchDataText({
    font: "inter",
    lineHeight: 3.2,
    weight: 700,
  });
  assert.equal(fixtures.report(preset, sewingInput, interTall).ok, false);
  assert.equal(fixtures.report(preset, workbenchInput, interTall).ok, true);
});

test("shared-workshop-booking tightens agreed and strip bounds for scaled machine and strip strokes", () => {
  const base = _createUnresolvedInput();
  const wideAgreed: Input = {
    ...base,
    labels: { ...base.labels, agreed: "W".repeat(24) },
  };
  const normal = _patchStrokeScale(1);
  const heavy = _patchStrokeScale(3);
  const agreedNormal = _getBounds(wideAgreed, normal, "labels.agreed");
  const agreedHeavy = _getBounds(wideAgreed, heavy, "labels.agreed");
  assert.ok(
    agreedHeavy.y + agreedHeavy.height < agreedNormal.y + agreedNormal.height &&
      Math.abs(agreedHeavy.y + agreedHeavy.height - 342.5) < 1e-6,
    `expected heavy sewing-machine top 342.5, got ${agreedHeavy.y + agreedHeavy.height}`,
  );
  const stripNormal = _getBounds(base, normal, "requests.0.stripNumber");
  const stripHeavy = _getBounds(base, heavy, "requests.0.stripNumber");
  assert.ok(stripHeavy.x > stripNormal.x && stripHeavy.y > stripNormal.y);
});

test("shared-workshop-booking skips whitespace participant transitively across both peers", () => {
  const base = _createUnresolvedInput();
  const style = fixtures.patchDataText({
    font: "inter",
    lineHeight: 2.2,
    weight: 700,
  });
  const pairedInput: Input = {
    ...base,
    requests: [
      {
        id: "a",
        participant: "W".repeat(22),
        requestedSlotId: "a",
        agreedSlotId: null,
      },
      { id: "b", participant: " ", requestedSlotId: "a", agreedSlotId: null },
      {
        id: "c",
        participant: "Maker C",
        requestedSlotId: "b",
        agreedSlotId: null,
      },
    ],
  };
  const openInput: Input = {
    ...pairedInput,
    requests: [
      pairedInput.requests[0],
      pairedInput.requests[1],
      { ...pairedInput.requests[2], participant: " " },
    ],
  };
  assert.equal(fixtures.report(preset, pairedInput, style).ok, true);
  const openFirst = _getBounds(openInput, style, "requests.0.participant");
  const pairedFirst = _getBounds(pairedInput, style, "requests.0.participant");
  assert.ok(
    pairedFirst.y + pairedFirst.height < openFirst.y + openFirst.height,
  );
  const colliding = _checkWhitespaceParticipantCollision(pairedInput, style);
  assert.equal(colliding.ok, false);
  assert.ok(_hasIssue(colliding, "requests.0.participant", "height-overflow"));
  assert.ok(_hasIssue(colliding, "requests.2.participant", "height-overflow"));
});

test("shared-workshop-booking clamps extreme post-clearance bounds without emitting invalid-input", () => {
  const extremeSource = _patchExtremeOverflowTheme();
  [stockContracts[preset].defaultInput, _createUnresolvedInput()].forEach(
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
