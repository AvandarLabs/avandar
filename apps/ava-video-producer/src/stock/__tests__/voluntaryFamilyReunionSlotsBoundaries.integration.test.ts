/** Voluntary Family Reunion face, checkmark, stroke, and clearance bounds. */

import assert from "node:assert/strict";
import test from "node:test";
import { getTextFitReportFromContent } from "../contracts/stockTextLayout/getTextFitReportFromContent";
import { getReunionClearanceRelations } from "../presets/VoluntaryFamilyReunion/getVoluntaryFamilyReunionTextSlots/getReunionClearanceRelations";
import {
  STOCK_TEXT_CANVAS,
  withStockTextClearance,
} from "../primitives/stockTextSlots";
import { stockContracts } from "../registry/stockContracts";
import { SurveillanceTravelVaccinationReunionFixtures as fixtures } from "./SurveillanceTravelVaccinationReunionFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type {
  StockTextRectangle,
  TextFitReport,
  TextSlot,
} from "../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../presets/VoluntaryFamilyReunion/VoluntaryFamilyReunion.schema";

const preset = "voluntary-family-reunion";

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
  input: Readonly<Input>,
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
    font: "inter",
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
    weight: 700,
    letterSpacing: 0.4,
    strokeWidth: 12,
    patch: {
      other: {
        video: {
          atomic: { strokeWidth: { extreme: 12 }, multiplier: { extreme: 3 } },
          semantic: {
            stroke: {
              default: "$atomic.strokeWidth.extreme",
              emphasis: "$atomic.strokeWidth.extreme",
              scale: "$atomic.multiplier.extreme",
            },
          },
        },
      },
    },
  });
}

function _checkWhitespacePeerCollision(
  input: Readonly<Input>,
  source: VideoThemeSource,
): TextFitReport {
  const peerSlots: TextSlot[] = fixtures
    .slots(preset, input, source)
    .map((slot) => {
      return {
        ...slot,
        y: slot.slotId === "scenarioCaption" ? 66 : slot.y,
        availableBounds: STOCK_TEXT_CANVAS,
      };
    });
  return getTextFitReportFromContent({
    item: preset,
    revision: 0,
    slots: withStockTextClearance(
      peerSlots,
      getReunionClearanceRelations(input),
    ),
  });
}

test("voluntary reunion admits JetBrains Mono and rejects Inter on the invitation heading boundary", () => {
  const base = stockContracts[preset].defaultInput;
  const boundaryInput: Input = {
    ...base,
    invitationLabels: {
      ...base.invitationLabels,
      heading: "WWWWWW WWWWWW WWWWWW",
    },
  };
  const monoSource = fixtures.patchDataText({
    font: "jetbrainsMono",
    lineHeight: 2.0,
    weight: 700,
    letterSpacing: 0.4,
  });
  const interSource = fixtures.patchDataText({
    font: "inter",
    lineHeight: 2.0,
    weight: 700,
    letterSpacing: 0.4,
  });
  assert.equal(fixtures.report(preset, boundaryInput, monoSource).ok, true);
  assert.doesNotThrow(() => {
    return fixtures.render(preset, boundaryInput, monoSource, 150);
  });
  const interReport = fixtures.report(preset, boundaryInput, interSource);
  assert.equal(interReport.ok, false);
  assert.ok(_hasIssue(interReport, "invitations.0.heading", "height-overflow"));
  assert.throws(() => {
    return fixtures.render(preset, boundaryInput, interSource, 150);
  }, /invitations\.0\.heading|invitations\.0\.acceptance/);
});

test("voluntary reunion tightens acceptance right edge against scaled checkmark stroke", () => {
  const dense = stockContracts[preset].fixtures[2].input;
  const baseBounds = _getBounds(
    dense,
    _patchStrokeScale(1),
    "invitations.0.acceptance",
  );
  const heavyBounds = _getBounds(
    dense,
    _patchStrokeScale(3),
    "invitations.0.acceptance",
  );
  assert.ok(
    heavyBounds.x + heavyBounds.width < baseBounds.x + baseBounds.width,
    `expected heavy checkmark to tighten right bound from ${baseBounds.x + baseBounds.width}, got ${heavyBounds.x + heavyBounds.width}`,
  );
});

test("voluntary reunion enforces obstacle-free vertical clearance between heading and acceptance", () => {
  const base = stockContracts[preset].defaultInput;
  const stackedInput: Input = {
    ...base,
    invitationLabels: {
      ...base.invitationLabels,
      heading: "WWWWWW WWWWWW WWWWWW",
    },
  };
  const compact = fixtures.patchDataText({
    font: "inter",
    lineHeight: 1.6,
    weight: 700,
    letterSpacing: 0.4,
  });
  const tall = fixtures.patchDataText({
    font: "inter",
    lineHeight: 2.0,
    weight: 700,
    letterSpacing: 0.4,
  });
  assert.equal(fixtures.report(preset, stackedInput, compact).ok, true);
  const tallReport = fixtures.report(preset, stackedInput, tall);
  assert.equal(tallReport.ok, false);
  assert.ok(
    _hasIssue(tallReport, "invitations.0.heading", "height-overflow") &&
      _hasIssue(tallReport, "invitations.0.acceptance", "height-overflow"),
  );
  assert.throws(() => {
    return fixtures.render(preset, stackedInput, tall, 150);
  }, /invitations\.0\.heading|invitations\.0\.acceptance/);
});

test("voluntary reunion skips whitespace group captions transitively across meeting and scenario", () => {
  const base = stockContracts[preset].defaultInput;
  const style = fixtures.patchDataText({
    font: "inter",
    lineHeight: 1.6,
    weight: 700,
  });
  const pairedInput: Input = {
    ...base,
    groups: base.groups.map((group) => {
      return { ...group, label: " " };
    }),
  };
  assert.equal(fixtures.report(preset, pairedInput, style).ok, true);
  const colliding = _checkWhitespacePeerCollision(pairedInput, style);
  assert.equal(colliding.ok, false);
  assert.ok(_hasIssue(colliding, "meetingLabel", "height-overflow"));
  assert.ok(_hasIssue(colliding, "scenarioCaption", "height-overflow"));
});

test("voluntary reunion clamps extreme post-clearance bounds without emitting invalid-input", () => {
  const dense = stockContracts[preset].fixtures[2].input;
  const extremeSource = _patchExtremeOverflowTheme();
  [stockContracts[preset].defaultInput, dense].forEach((input) => {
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
      report.issues.filter((issue) => {
        return issue.reason === "invalid-input";
      }),
      [],
    );
  });
});

test("voluntary reunion rejects invitation heading collisions with checkmark when acceptance is blank", () => {
  const base = stockContracts[preset].defaultInput;
  const style = fixtures.patchDataText({
    font: "inter",
    lineHeight: 2.6,
    weight: 700,
    letterSpacing: 0.4,
  });
  const shortHeadingInput: Input = {
    ...base,
    invitationLabels: { heading: "Invitation", acceptance: "" },
  };
  assert.equal(fixtures.report(preset, shortHeadingInput, style).ok, true);
  const collidingInput: Input = {
    ...base,
    invitationLabels: {
      heading: "WWWWWWW WWWWWW WWWWWWWWWWW",
      acceptance: "",
    },
  };
  const report = fixtures.report(preset, collidingInput, style);
  assert.equal(report.ok, false);
  assert.ok(
    report.issues.some((issue) => {
      return issue.slotId === "invitations.0.heading";
    }) &&
      report.issues.some((issue) => {
        return issue.slotId === "invitations.1.heading";
      }),
  );
});
