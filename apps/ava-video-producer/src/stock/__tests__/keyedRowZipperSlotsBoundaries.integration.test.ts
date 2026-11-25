/** Keyed Row Zipper face, corner, heading, and key-cell boundary checks. */
import assert from "node:assert/strict";
import test from "node:test";
import { getScopedVideoThemeSource } from "../../videoTheme/VideoThemeScope/getScopedVideoThemeSource/getScopedVideoThemeSource";
import { stockContracts } from "../registry/stockContracts";
import { getChartSource } from "./chartSlots.fixtures";
import { PickerZipperDrilldownFixtures as fixtures } from "./PickerZipperDrilldownFixtures";
import type { TextFitReport } from "../contracts/stockTextLayout/stockTextLayout.types";

const preset = "keyed-row-zipper";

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

test("keyed row zipper admits JetBrains Mono and rejects Figtree on the same literal facing key boundary", () => {
  const base = stockContracts[preset].defaultInput;
  const boundaryInput = {
    ...base,
    leftRows: [{ key: "WWWWWWWWWW", value: "Paper" }],
    rightRows: [{ key: "WWWWWWWWWW", value: "Bay A" }],
    showUnmatchedTray: false,
  };
  const dataSizePatch = {
    text: { graphic: { data: { size: 18, weight: 700 } } },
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
    _hasIssue(figtreeReport, "leftRows.0.key", "word-overflow"),
    JSON.stringify(figtreeReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, boundaryInput, figtreeSource, 150);
  }, /leftRows\.0\.key/);
});

test("keyed row zipper applies additive rounded-corner insets across result rows, shrinking context rows, and missing partners", () => {
  const base = stockContracts[preset].defaultInput;
  const rounded = _patchSemantic({ corner: { chip: 12, scale: 3 } }, "inter");
  const square = _patchSemantic({ corner: { chip: 12, scale: 0 } }, "inter");

  const leftKeyRounded = _getBounds(base, rounded, "leftRows.0.key");
  const leftKeySquare = _getBounds(base, square, "leftRows.0.key");
  assert.ok(
    leftKeyRounded.x + leftKeyRounded.width <
      leftKeySquare.x + leftKeySquare.width,
  );

  const rightKeyRounded = _getBounds(base, rounded, "rightRows.0.key");
  const rightKeySquare = _getBounds(base, square, "rightRows.0.key");
  assert.ok(rightKeyRounded.x > rightKeySquare.x);

  [
    "leftRows.0.value",
    "rightRows.2.value",
    "leftRows.1.missingPartner",
  ].forEach((slotId) => {
    const roundedBounds = _getBounds(base, rounded, slotId);
    const squareBounds = _getBounds(base, square, slotId);
    assert.ok(roundedBounds.x > squareBounds.x, `${slotId}: left inset`);
    assert.ok(
      roundedBounds.x + roundedBounds.width <
        squareBounds.x + squareBounds.width,
      `${slotId}: right inset`,
    );
  });
});

test("keyed row zipper enforces 2D X-overlap clearance between headings, key labels, and key cells", () => {
  const base = stockContracts[preset].defaultInput;
  const source = _patchSemantic({}, "inter");
  const narrowKeyInput = {
    ...base,
    labels: { ...base.labels, left: "W".repeat(24), key: "Key" },
  };
  const narrowKeyLeftBounds = _getBounds(narrowKeyInput, source, "labels.left");
  const wideKeyInput = {
    ...narrowKeyInput,
    labels: { ...narrowKeyInput.labels, key: "W".repeat(24) },
  };
  const wideKeyLeftBounds = _getBounds(wideKeyInput, source, "labels.left");
  assert.equal(narrowKeyLeftBounds.y + narrowKeyLeftBounds.height, 153.5);
  assert.ok(
    wideKeyLeftBounds.y + wideKeyLeftBounds.height < 140,
    `wide key should cap labels.left bottom: ${JSON.stringify(wideKeyLeftBounds)}`,
  );

  const shortLeftValue = _getBounds(base, source, "leftRows.0.value");
  const longLeftValue = _getBounds(
    {
      ...base,
      leftRows: [
        { key: "A", value: "W".repeat(22) },
        ...base.leftRows.slice(1),
      ],
    },
    source,
    "leftRows.0.value",
  );
  assert.equal(shortLeftValue.y, 154.5);
  assert.equal(longLeftValue.y, 176);
});
