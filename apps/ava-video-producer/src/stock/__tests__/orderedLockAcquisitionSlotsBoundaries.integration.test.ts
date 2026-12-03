import assert from "node:assert/strict";
import test from "node:test";
/** Ordered Lock face, key-stroke, corner, lift, and clearance checks. */
import { propEq } from "@avandar/utils";
import { getScopedVideoThemeSource } from "../../videoTheme/VideoThemeScope/getScopedVideoThemeSource/getScopedVideoThemeSource";
import { stockContracts } from "../registry/stockContracts";
import { getChartSource } from "./chartSlots.fixtures";
import { LockRefreshConflictFixtures as fixtures } from "./LockRefreshConflictFixtures";
import type { TextFitReport } from "../contracts/stockTextLayout/stockTextLayout.types";

const preset = "ordered-lock-acquisition";

function _patchSemantic(
  semantic: Record<string, unknown>,
  font = "figtreeStudio",
  lineHeight = 1.5,
) {
  return getScopedVideoThemeSource({
    outer: getChartSource(font, lineHeight),
    inner: { patches: [{ other: { video: { semantic } } }] },
  });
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
  input: unknown,
  source: ReturnType<typeof _patchSemantic>,
  slotId: string,
) {
  const slot = fixtures.slots(preset, input, source).find((candidate) => {
    return candidate.slotId === slotId;
  });
  assert.ok(slot?.availableBounds, slotId);
  return slot.availableBounds;
}

test("ordered lock acquisition admits JetBrains Mono and rejects Figtree on the same literal request-tile width boundary", () => {
  const base = stockContracts[preset].defaultInput;
  const wideId = "W".repeat(10);
  const boundaryInput = {
    ...base,
    resources: [
      { id: wideId, label: "Table A" },
      { id: "b", label: "Table B" },
    ],
    operations: [
      { id: "one", label: "Operation 1", requestedIds: [wideId, "b"] },
      { id: "two", label: "Operation 2", requestedIds: ["b", wideId] },
    ],
  };
  const dataSizePatch = {
    text: { graphic: { data: { size: 20, weight: "700" } } },
  };
  const monoSource = _patchSemantic(dataSizePatch, "jetbrainsMono");
  const figtreeSource = _patchSemantic(dataSizePatch, "figtreeStudio");
  const monoReport = fixtures.report(preset, boundaryInput, monoSource);
  assert.equal(monoReport.ok, true, JSON.stringify(monoReport.issues));
  assert.doesNotThrow(() => {
    return fixtures.render(preset, boundaryInput, monoSource, 150);
  });
  const figtreeReport = fixtures.report(preset, boundaryInput, figtreeSource);
  assert.equal(figtreeReport.ok, false);
  assert.ok(
    _hasIssue(figtreeReport, "operations.0.requests.0.id", "word-overflow"),
    JSON.stringify(figtreeReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, boundaryInput, figtreeSource, 150);
  }, /operations\.0\.requests\.0\.id|resources\.0\.id/);
});

test("ordered lock acquisition tightens tray and request-tile right bounds when exclusive key stroke expands", () => {
  const base = stockContracts[preset].defaultInput;
  const wideId = "W".repeat(10);
  const input = {
    ...base,
    resources: [
      { id: wideId, label: "Table A" },
      { id: "b", label: "Table B" },
    ],
    operations: [
      { id: "one", label: "Operation 1", requestedIds: [wideId, "b"] },
      { id: "two", label: "Operation 2", requestedIds: ["b", wideId] },
    ],
  };
  const thinKey = _patchSemantic({
    stroke: { default: 1, scale: 1 },
    text: { graphic: { data: { size: 19, weight: "700" } } },
  });
  const thickKey = _patchSemantic({
    stroke: { default: 12, scale: 3 },
    text: { graphic: { data: { size: 19, weight: "700" } } },
  });
  const thinTile = _getBounds(input, thinKey, "operations.0.requests.0.id");
  const thickTile = _getBounds(input, thickKey, "operations.0.requests.0.id");
  assert.ok(thickTile.x + thickTile.width < thinTile.x + thinTile.width);

  const thinTray = _getBounds(input, thinKey, "resources.0.id");
  const thickTray = _getBounds(input, thickKey, "resources.0.id");
  assert.ok(thickTray.x + thickTray.width < thinTray.x + thinTray.width);

  assert.equal(fixtures.report(preset, input, thinKey).ok, true);
  const thickReport = fixtures.report(preset, input, thickKey);
  assert.equal(thickReport.ok, false);
  assert.ok(
    _hasIssue(thickReport, "operations.0.requests.0.id", "word-overflow"),
    JSON.stringify(thickReport.issues),
  );
});

test("ordered lock acquisition applies additive rounded-corner insets on resource trays and request tiles", () => {
  const input = stockContracts[preset].defaultInput;
  const rounded = _patchSemantic({ corner: { scale: 3 } }, "inter");
  const square = _patchSemantic({ corner: { scale: 0 } }, "inter");
  const roundedTray = _getBounds(input, rounded, "resources.0.id");
  const squareTray = _getBounds(input, square, "resources.0.id");
  assert.ok(roundedTray.x > squareTray.x);
  const roundedTile = _getBounds(input, rounded, "operations.0.requests.0.id");
  const squareTile = _getBounds(input, square, "operations.0.requests.0.id");
  assert.ok(roundedTile.x > squareTile.x);
});

test("ordered lock acquisition enforces 2D lifted-tile clearance on copy.context and tray clearance on copy.before", () => {
  const base = {
    ...stockContracts[preset].defaultInput,
    showOriginalOrder: false,
  };
  const longCaptions = {
    ...base,
    copy: {
      before: `${"W".repeat(28)} g`,
      after: "After",
      context: `${"W".repeat(28)} \u00C5`,
    },
  };
  const op0LiftsLongCaptions = {
    ...longCaptions,
    resources: [base.resources[1], base.resources[0]],
  };
  const shortCaptions = {
    ...base,
    copy: {
      before: "g",
      after: "A",
      context: "\u00C5",
    },
  };
  const defaultTheme = _patchSemantic({});
  const shortContextBounds = _getBounds(
    shortCaptions,
    defaultTheme,
    "copy.context",
  );
  const op1LiftsContextBounds = _getBounds(
    longCaptions,
    defaultTheme,
    "copy.context",
  );
  const op0LiftsContextBounds = _getBounds(
    op0LiftsLongCaptions,
    defaultTheme,
    "copy.context",
  );
  assert.ok(shortContextBounds.y < 474.5);
  assert.equal(op1LiftsContextBounds.y, 574.5);
  assert.equal(op0LiftsContextBounds.y, 474.5);

  const roughBoxTheme = _patchSemantic({
    sketch: { box: { roughness: 2, bowing: 2, seed: 1, randomness: 1 } },
  });
  const longRoughReport = fixtures.report(preset, longCaptions, roughBoxTheme);
  assert.ok(
    longRoughReport.issues.some((issue) => {
      return (
        issue.slotId === "copy.context" &&
        issue.reason === "unsupported-geometry" &&
        issue.field === "sketch.box"
      );
    }),
    JSON.stringify(longRoughReport.issues),
  );
  const shortRoughReport = fixtures.report(
    preset,
    shortCaptions,
    roughBoxTheme,
  );
  assert.equal(
    shortRoughReport.issues.some(propEq("slotId", "copy.context")),
    false,
    JSON.stringify(shortRoughReport.issues),
  );

  const shortBeforeBounds = _getBounds(
    shortCaptions,
    defaultTheme,
    "copy.before",
  );
  const longBeforeBounds = _getBounds(
    longCaptions,
    defaultTheme,
    "copy.before",
  );
  assert.equal(longBeforeBounds.y + longBeforeBounds.height, 54.5);
  assert.ok(shortBeforeBounds.y + shortBeforeBounds.height > 54.5);
});

test("ordered lock acquisition keeps transitive left-column clearance across whitespace operation labels", () => {
  const base = stockContracts[preset].defaultInput;
  const input = {
    ...base,
    resources: [
      { id: "\u00C5g", label: "Table A" },
      { id: "bg", label: "Table B" },
    ],
    operations: [
      { ...base.operations[0], requestedIds: ["\u00C5g", "bg"] },
      { ...base.operations[1], label: " ", requestedIds: ["bg", "\u00C5g"] },
    ],
  };
  const tallOriginalOrder = _patchSemantic(
    { text: { graphic: { data: { size: 160 } } } },
    "inter",
  );
  const report = fixtures.report(preset, input, tallOriginalOrder);
  assert.equal(report.ok, false);
  assert.ok(
    _hasIssue(report, "operations.0.originalOrder.1", "height-overflow") &&
      _hasIssue(report, "operations.1.originalOrder.0", "height-overflow"),
    JSON.stringify(report.issues),
  );
  const tightenedUpper = _getBounds(
    input,
    tallOriginalOrder,
    "operations.0.originalOrder.1",
  );
  assert.ok(tightenedUpper.y + tightenedUpper.height < 390);
});
