/** Dashboard Slot Assembly face, corner, clearance, and occlusion bounds. */
import assert from "node:assert/strict";
import test from "node:test";
import { stockContracts } from "../registry/stockContracts";
import { CustodyDashboardApertureDetourFixtures as fixtures } from "./CustodyDashboardApertureDetourFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type {
  StockTextRectangle,
  TextFitReport,
} from "../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../presets/DashboardSlotAssembly/DashboardSlotAssembly.schema";

const preset = "dashboard-slot-assembly";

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

function _patchCellCornerAndStroke(
  cornerScale: number,
  strokeScale: number,
): VideoThemeSource {
  return fixtures.patchTheme({
    font: "inter",
    patch: {
      other: {
        video: {
          atomic: {
            multiplier: { corner: cornerScale, stroke: strokeScale },
          },
          semantic: {
            corner: { scale: "$atomic.multiplier.corner" },
            stroke: { scale: "$atomic.multiplier.stroke" },
          },
        },
      },
    },
  });
}

test("dashboard slot assembly admits JetBrains Mono and rejects Inter on the same widget title face boundary", () => {
  const base = stockContracts[preset].defaultInput;
  const boundaryInput: Input = {
    ...base,
    widgets: [
      base.widgets[0],
      { ...base.widgets[1], title: "W".repeat(28) },
      ...base.widgets.slice(2),
    ],
  };
  const monoSource = fixtures.patchDataText({
    font: "jetbrainsMono",
    lineHeight: 2.3,
    weight: 700,
    letterSpacing: 0.35,
  });
  const interSource = fixtures.patchDataText({
    font: "inter",
    lineHeight: 2.3,
    weight: 700,
    letterSpacing: 0.35,
  });
  const passReport = fixtures.report(preset, boundaryInput, monoSource);
  assert.equal(passReport.ok, true, JSON.stringify(passReport.issues));
  assert.doesNotThrow(() => {
    return fixtures.render(preset, boundaryInput, monoSource, 150);
  });
  const failReport = fixtures.report(preset, boundaryInput, interSource);
  assert.equal(failReport.ok, false);
  assert.ok(
    _hasIssue(failReport, "widgets.1.title", "height-overflow") &&
      _hasIssue(failReport, "widgets.1.lines.0", "height-overflow"),
    JSON.stringify(failReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, boundaryInput, interSource, 150);
  }, /widgets\.1\.title|widgets\.1\.lines\.0/);
});

test("dashboard slot assembly combines rounded corner and stroke insets additively inside widget panels", () => {
  const base = stockContracts[preset].defaultInput;
  const wideTitleInput: Input = {
    ...base,
    widgets: [
      { ...base.widgets[0], title: "W".repeat(24) },
      ...base.widgets.slice(1),
    ],
  };
  const sharpSource = _patchCellCornerAndStroke(0, 1);
  const roundedHeavySource = _patchCellCornerAndStroke(3, 3);
  assert.equal(fixtures.report(preset, wideTitleInput, sharpSource).ok, true);
  assert.equal(
    fixtures.report(preset, wideTitleInput, roundedHeavySource).ok,
    true,
  );

  const sharpBounds = _getBounds(
    wideTitleInput,
    sharpSource,
    "widgets.0.title",
  );
  const roundedBounds = _getBounds(
    wideTitleInput,
    roundedHeavySource,
    "widgets.0.title",
  );
  assert.ok(
    roundedBounds.x > sharpBounds.x &&
      roundedBounds.x + roundedBounds.width < sharpBounds.x + sharpBounds.width,
    JSON.stringify({ sharpBounds, roundedBounds }),
  );
});

test("dashboard slot assembly enforces vertical clearance between board title and scope chip", () => {
  const base = stockContracts[preset].defaultInput;
  const twoLineBoardInput: Input = {
    ...base,
    boardTitle: "W".repeat(48),
  };
  const compactSource = fixtures.patchDataText({
    font: "inter",
    lineHeight: 1.3,
    weight: 700,
    letterSpacing: 0.4,
  });
  const tallSource = fixtures.patchDataText({
    font: "inter",
    lineHeight: 2.4,
    weight: 700,
    letterSpacing: 0.4,
  });
  const passReport = fixtures.report(preset, twoLineBoardInput, compactSource);
  assert.equal(passReport.ok, true, JSON.stringify(passReport.issues));
  assert.doesNotThrow(() => {
    return fixtures.render(preset, twoLineBoardInput, compactSource, 150);
  });
  const failReport = fixtures.report(preset, twoLineBoardInput, tallSource);
  assert.equal(failReport.ok, false);
  assert.ok(
    _hasIssue(failReport, "boardTitle", "height-overflow"),
    JSON.stringify(failReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, twoLineBoardInput, tallSource, 150);
  }, /boardTitle/);
});

test("dashboard slot assembly detects opaque foreground panel occlusion during travel while passing clear layout", () => {
  const source = fixtures.theme("figtreeStudio");
  const clearInput = stockContracts[preset].defaultInput;
  const occludedInput = stockContracts[preset].fixtures[3].input;

  const passReport = fixtures.report(preset, clearInput, source);
  assert.equal(passReport.ok, true, JSON.stringify(passReport.issues));
  assert.doesNotThrow(() => {
    return fixtures.render(preset, clearInput, source, 52);
  });

  const failReport = fixtures.report(preset, occludedInput, source);
  assert.equal(failReport.ok, false);
  assert.ok(
    _hasIssue(failReport, "widgets.1.lines.0", "height-overflow") &&
      _hasIssue(failReport, "widgets.1.lines.1", "height-overflow"),
    JSON.stringify(failReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, occludedInput, source, 52);
  }, /widgets\.1\.lines/);
});
