/** Expiring Lease face, circle, collar, dock, and transitive bounds checks. */
import assert from "node:assert/strict";
import test from "node:test";
import { getScopedVideoThemeSource } from "../../videoTheme/VideoThemeScope/getScopedVideoThemeSource/getScopedVideoThemeSource";
import { stockContracts } from "../registry/stockContracts";
import { getChartSource } from "./chartSlots.fixtures";
import { NormalizationFocusLeaseSpliceFixtures as fixtures } from "./NormalizationFocusLeaseSpliceFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type {
  StockTextRectangle,
  TextFitReport,
} from "../contracts/stockTextLayout/stockTextLayout.types";

const preset = "expiring-lease";

function _patchSemantic(
  semantic: Record<string, unknown>,
  font = "figtreeStudio",
  lineHeight = 1.5,
): VideoThemeSource {
  return getScopedVideoThemeSource({
    outer: fixtures.theme(font, lineHeight),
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
  source: VideoThemeSource,
  slotId: string,
): StockTextRectangle {
  const slot = fixtures.slots(preset, input, source).find((candidate) => {
    return candidate.slotId === slotId;
  });
  assert.ok(slot?.availableBounds, slotId);
  return slot.availableBounds;
}

test("expiring lease admits JetBrains Mono and rejects Inter on the same lifetime unit collar boundary", () => {
  const base = stockContracts[preset].defaultInput;
  const boundaryInput = {
    ...base,
    holderId: "editor-b",
    lifetime: { value: 4, unit: "WWWWWWWWWWWWWWWWWWWW" },
  };
  const patch = {
    stroke: { scale: 3 },
    text: { graphic: { data: { weight: 700, letterSpacing: 0.34 } } },
  };
  const monoSource = _patchSemantic(patch, "jetbrainsMono");
  const interSource = _patchSemantic(patch, "inter");
  const monoReport = fixtures.report(preset, boundaryInput, monoSource);
  assert.equal(monoReport.ok, true, JSON.stringify(monoReport.issues));
  assert.doesNotThrow(() => {
    return fixtures.render(preset, boundaryInput, monoSource, 150);
  });
  const interReport = fixtures.report(preset, boundaryInput, interSource);
  assert.equal(interReport.ok, false);
  assert.ok(
    _hasIssue(interReport, "lifetime.unit", "word-overflow"),
    JSON.stringify(interReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, boundaryInput, interSource, 150);
  }, /lifetime\.unit/);
});

test("expiring lease enforces dock ring, socket ring, and holder collar stroke clearance", () => {
  const base = stockContracts[preset].defaultInput;
  const thinStroke = _patchSemantic(
    { stroke: { emphasis: 2, scale: 1 } },
    "inter",
  );
  const thickStroke = _patchSemantic(
    { stroke: { emphasis: 12, scale: 3 } },
    "inter",
  );
  assert.equal(fixtures.report(preset, base, thinStroke).ok, true);

  const thinDock = _getBounds(base, thinStroke, "copy.dock");
  const thickDock = _getBounds(base, thickStroke, "copy.dock");
  assert.ok(
    thickDock.y > thinDock.y,
    "thick dock stroke pushes copy.dock top bound downward",
  );
  const thickDockReport = fixtures.report(preset, base, thickStroke);
  assert.equal(thickDockReport.ok, false);
  assert.ok(
    _hasIssue(thickDockReport, "copy.dock", "height-overflow"),
    JSON.stringify(thickDockReport.issues),
  );

  const thinSocket = _getBounds(base, thinStroke, "participants.1.label");
  const thickSocket = _getBounds(base, thickStroke, "participants.1.label");
  assert.ok(
    thickSocket.y + thickSocket.height < thinSocket.y + thinSocket.height,
    "thick socket emphasis stroke shrinks middle participant label bottom bound",
  );
});

test("expiring lease enforces transitive caption clearance across whitespace intermediate and rejects legacy neighbors", () => {
  const base = stockContracts[preset].defaultInput;
  const gapInput = {
    ...base,
    copy: {
      ...base.copy,
      dock: "Pool caption",
      unassigned: " ",
      expired: "Lease ended",
    },
  };
  const source = fixtures.theme("inter");
  assert.equal(fixtures.report(preset, gapInput, source).ok, true);

  const withDock = _getBounds(gapInput, source, "copy.expired");
  const withoutDock = _getBounds(
    { ...gapInput, copy: { ...gapInput.copy, dock: " " } },
    source,
    "copy.expired",
  );
  assert.ok(
    withDock.y > withoutDock.y,
    "copy.expired clears copy.dock transitively when copy.unassigned is whitespace",
  );

  const mixedLegacyReport = fixtures.report(
    preset,
    base,
    getChartSource("figtreeStudio"),
  );
  assert.equal(mixedLegacyReport.ok, false);
  assert.ok(
    _hasIssue(mixedLegacyReport, "lifetime.unit", "unsupported-geometry"),
    JSON.stringify(mixedLegacyReport.issues),
  );
});
