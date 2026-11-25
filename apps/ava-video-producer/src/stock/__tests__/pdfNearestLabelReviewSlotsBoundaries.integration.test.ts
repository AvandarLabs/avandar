/** PDF Nearest Label Review face, corner, overlap, and choice-mark checks. */
import assert from "node:assert/strict";
import test from "node:test";
import { getScopedVideoThemeSource } from "../../videoTheme/VideoThemeScope/getScopedVideoThemeSource/getScopedVideoThemeSource";
import { stockContracts } from "../registry/stockContracts";
import { getChartSource } from "./chartSlots.fixtures";
import { ReviewPushdownCachePlanFixtures as fixtures } from "./ReviewPushdownCachePlanFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type {
  StockTextRectangle,
  TextFitReport,
} from "../contracts/stockTextLayout/stockTextLayout.types";

const preset = "pdf-nearest-label-review";

function _patchSemantic(
  semantic: Record<string, unknown>,
  font = "figtreeStudio",
  lineHeight = 1.5,
): VideoThemeSource {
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
  source: VideoThemeSource,
  slotId: string,
): StockTextRectangle {
  const slot = fixtures.slots(preset, input, source).find((candidate) => {
    return candidate.slotId === slotId;
  });
  assert.ok(slot?.availableBounds, slotId);
  return slot.availableBounds;
}

test("pdf nearest label review admits JetBrains Mono and rejects Figtree on the same literal extraction figure boundary", () => {
  const base = stockContracts[preset].defaultInput;
  const boundaryInput = {
    ...base,
    figure: { ...base.figure, text: "WWWWWWWWWWWW" },
    showDistanceValues: false,
  };
  const dataPatch = {
    text: { graphic: { data: { size: 32, weight: 700 } } },
  };
  const monoSource = _patchSemantic(dataPatch, "jetbrainsMono");
  const figtreeSource = _patchSemantic(dataPatch, "figtreeStudio");
  const monoReport = fixtures.report(preset, boundaryInput, monoSource);
  assert.equal(monoReport.ok, true, JSON.stringify(monoReport.issues));
  assert.doesNotThrow(() => {
    return fixtures.render(preset, boundaryInput, monoSource, 150);
  });
  const figtreeReport = fixtures.report(preset, boundaryInput, figtreeSource);
  assert.equal(figtreeReport.ok, false);
  assert.ok(
    _hasIssue(figtreeReport, "extraction.figure", "word-overflow"),
    JSON.stringify(figtreeReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, boundaryInput, figtreeSource, 150);
  }, /extraction\.figure/);
});

test("pdf nearest label review applies additive rounded-corner insets across candidate rail cards", () => {
  const base = stockContracts[preset].defaultInput;
  const rounded = _patchSemantic({ corner: { chip: 12, scale: 3 } }, "inter");
  const square = _patchSemantic({ corner: { chip: 12, scale: 0 } }, "inter");

  ["labels.0.index", "labels.1.index"].forEach((slotId) => {
    const roundedBounds = _getBounds(base, rounded, slotId);
    const squareBounds = _getBounds(base, square, slotId);
    assert.ok(roundedBounds.x > squareBounds.x, `${slotId}: left inset`);
  });

  ["labels.0.text", "labels.1.text"].forEach((slotId) => {
    const roundedBounds = _getBounds(base, rounded, slotId);
    const squareBounds = _getBounds(base, square, slotId);
    assert.ok(
      roundedBounds.x + roundedBounds.width <
        squareBounds.x + squareBounds.width,
      `${slotId}: right inset`,
    );
  });

  ["labels.0.distance", "labels.1.distance"].forEach((slotId) => {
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

test("pdf nearest label review enforces 2D X-overlap and transitive top clearance above figure text", () => {
  const base = stockContracts[preset].defaultInput;
  const source = _patchSemantic({}, "inter");
  const narrowSource = {
    ...base,
    copy: { ...base.copy, source: "A" },
  };
  const wideSource = {
    ...base,
    copy: { ...base.copy, source: "W".repeat(12) },
  };
  const narrowBounds = _getBounds(narrowSource, source, "copy.source");
  const wideBounds = _getBounds(wideSource, source, "copy.source");
  assert.equal(narrowBounds.y + narrowBounds.height, 169.5);
  assert.ok(
    wideBounds.y + wideBounds.height < 145,
    `wide source should clear figure.text top: ${JSON.stringify(wideBounds)}`,
  );

  const blankSource = {
    ...base,
    copy: { ...base.copy, source: " " },
  };
  const blankReport = fixtures.report(preset, blankSource, source);
  assert.equal(blankReport.ok, true, JSON.stringify(blankReport.issues));
  const contextBounds = _getBounds(blankSource, source, "copy.context");
  assert.ok(
    contextBounds.y + contextBounds.height < 145,
    `copy.context must transitively clear figure.text when copy.source is whitespace`,
  );
});

test("pdf nearest label review shrinks right clearance when choice mark stroke intrudes into rail, result, and extraction slots", () => {
  const base = stockContracts[preset].defaultInput;
  const control = _patchSemantic({ stroke: { default: 2, scale: 1 } }, "inter");
  const thick = _patchSemantic({ stroke: { default: 12, scale: 3 } }, "inter");

  const controlReport = fixtures.report(preset, base, control);
  assert.equal(controlReport.ok, true, JSON.stringify(controlReport.issues));

  ["labels.0.text", "labels.1.text", "copy.result", "extraction.label"].forEach(
    (slotId) => {
      const controlBounds = _getBounds(base, control, slotId);
      const thickBounds = _getBounds(base, thick, slotId);
      assert.ok(
        thickBounds.x + thickBounds.width <
          controlBounds.x + controlBounds.width,
        `${slotId}: thick choice mark should shrink right bound`,
      );
      assert.equal(thickBounds.x + thickBounds.width, 890);
    },
  );
});
