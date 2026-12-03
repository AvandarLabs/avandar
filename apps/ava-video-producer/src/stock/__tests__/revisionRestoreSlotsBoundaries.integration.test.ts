/** Revision Restore face, envelope, clearance, corner, and stroke bounds. */
import assert from "node:assert/strict";
import test from "node:test";
import { stockContracts } from "../registry/stockContracts";
import { PriorityRejectRevisionScheduleFixtures as fixtures } from "./PriorityRejectRevisionScheduleFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type {
  StockTextRectangle,
  TextFitReport,
} from "../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../presets/RevisionRestore/RevisionRestore.schema";

const preset = "revision-restore";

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

test("revision restore admits JetBrains Mono and rejects Inter on the status caption document-top boundary", () => {
  const base = stockContracts[preset].defaultInput;
  const boundaryInput: Input = {
    ...base,
    statusLabels: {
      ...base.statusLabels,
      current: `${"W".repeat(24)}g`,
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
    return fixtures.render(preset, boundaryInput, monoSource, 36);
  });
  const interReport = fixtures.report(preset, boundaryInput, interSource);
  assert.equal(interReport.ok, false);
  assert.ok(
    _hasIssue(interReport, "statusLabels.current", "height-overflow"),
    JSON.stringify(interReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, boundaryInput, interSource, 36);
  }, /statusLabels\.current/);
});

test("revision restore enforces frame-invariant envelopeTexts when only restored status overflows", () => {
  const base = stockContracts[preset].defaultInput;
  const restoredOverflowInput: Input = {
    ...base,
    statusLabels: {
      ...base.statusLabels,
      current: "OK",
      restored: `${"W".repeat(24)}g`,
    },
  };
  const interSource = fixtures.patchDataText({
    font: "inter",
    lineHeight: 2.0,
    weight: 700,
    letterSpacing: 0.4,
  });
  const report = fixtures.report(preset, restoredOverflowInput, interSource);
  assert.equal(report.ok, false);
  assert.ok(
    _hasIssue(report, "statusLabels.current", "height-overflow"),
    JSON.stringify(report.issues),
  );
  [36, 150].forEach((frame) => {
    assert.throws(() => {
      return fixtures.render(preset, restoredOverflowInput, interSource, frame);
    }, /statusLabels\.current/);
  });
});

test("revision restore enforces vertical clearance between stacked working document lines", () => {
  const base = stockContracts[preset].defaultInput;
  const tallLineInput: Input = {
    ...base,
    revisions: [
      base.revisions[0],
      base.revisions[1],
      {
        ...base.revisions[2],
        content: [`${"W".repeat(10)} ${"W".repeat(10)}g`, "Short line"],
      },
    ],
  };
  const compactSource = fixtures.patchDataText({
    font: "inter",
    lineHeight: 2.0,
    weight: 700,
    letterSpacing: 0.2,
  });
  const tallSource = fixtures.patchDataText({
    font: "inter",
    lineHeight: 2.4,
    weight: 700,
    letterSpacing: 0.2,
  });
  assert.equal(fixtures.report(preset, tallLineInput, compactSource).ok, true);
  const failReport = fixtures.report(preset, tallLineInput, tallSource);
  assert.equal(failReport.ok, false);
  assert.ok(
    _hasIssue(failReport, "current.content.0", "height-overflow") &&
      _hasIssue(failReport, "current.content.1", "height-overflow"),
    JSON.stringify(failReport.issues),
  );
});

test("revision restore tightens history caption and document inner bounds under stroke scaling and slate corners", () => {
  const base = stockContracts[preset].defaultInput;
  const pageInput: Input = {
    ...base,
    statusLabels: {
      ...base.statusLabels,
      history: "W".repeat(28),
    },
  };
  const slateInput: Input = { ...base, surface: "slate" };
  const baseSource = _patchStrokeScale(1);
  const heavySource = _patchStrokeScale(3);
  const historyBase = _getBounds(pageInput, baseSource, "statusLabels.history");
  const historyHeavy = _getBounds(
    pageInput,
    heavySource,
    "statusLabels.history",
  );
  assert.ok(
    historyHeavy.y > historyBase.y &&
      historyHeavy.y + historyHeavy.height < historyBase.y + historyBase.height,
    "heavier stroke scale tightens history heading from both document bottom and selected card top",
  );
  const pageLine = _getBounds(base, baseSource, "current.content.0");
  const slateLine = _getBounds(slateInput, baseSource, "current.content.0");
  assert.ok(
    slateLine.width <= pageLine.width,
    "slate 22 px document corners never loosen horizontal bounds relative to 5 px page corners",
  );
});
