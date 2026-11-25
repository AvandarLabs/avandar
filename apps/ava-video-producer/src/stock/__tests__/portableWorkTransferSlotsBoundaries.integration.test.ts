/** Portable Work Transfer face, corner, bench, hand, and clearance bounds. */
import assert from "node:assert/strict";
import test from "node:test";
import { makeResolvedVideoThemeFromSource } from "../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import { getVisibleTransferCopyPoses } from "../presets/PortableWorkTransfer/getPortableWorkTransferTextSlots/getTransferCoverSlots";
import { getTransferTimelineFromTheme } from "../presets/PortableWorkTransfer/PortableWorkTransferTextGeometry";
import { stockContracts } from "../registry/stockContracts";
import { PluginTransferSnapshotLeakFixtures as fixtures } from "./PluginTransferSnapshotLeakFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type {
  StockTextRectangle,
  TextFitReport,
} from "../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../presets/PortableWorkTransfer/PortableWorkTransfer.schema";

const preset = "portable-work-transfer";

function _createClearedInput(): Input {
  return {
    ...stockContracts[preset].defaultInput,
    artifacts: [
      { id: "a", label: "Notes", kind: "note" },
      { id: "b", label: "Sheet", kind: "sheet" },
    ],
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
    font: "inter",
    patch: {
      radius: { xl: "24px" },
      other: {
        video: {
          atomic: {
            multiplier: { selected: scale },
          },
          semantic: {
            corner: {
              chip: "$radius.xl",
              cell: "$radius.xl",
              scale: "$atomic.multiplier.selected",
            },
          },
        },
      },
    },
  });
}

function _patchHeavyBenchStroke(): VideoThemeSource {
  return fixtures.patchTheme({
    font: "inter",
    patch: {
      other: {
        video: {
          atomic: {
            strokeWidth: { max: 12 },
            multiplier: { triple: 3 },
          },
          semantic: {
            stroke: {
              heavy: "$atomic.strokeWidth.max",
              scale: "$atomic.multiplier.triple",
            },
          },
        },
      },
    },
  });
}

test("portable work transfer admits JetBrains Mono and rejects Inter on the same copies caption face boundary", () => {
  const base = _createClearedInput();
  const boundaryInput: Input = {
    ...base,
    labels: {
      ...base.labels,
      copies: "WWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWW",
    },
  };
  const monoSource = fixtures.theme("jetbrainsMono");
  const interSource = fixtures.theme("inter");
  assert.equal(fixtures.report(preset, boundaryInput, monoSource).ok, true);
  assert.doesNotThrow(() => {
    return fixtures.render(preset, boundaryInput, monoSource, 60);
  });
  const interReport = fixtures.report(preset, boundaryInput, interSource);
  assert.equal(interReport.ok, false);
  assert.ok(
    _hasIssue(interReport, "labels.copies", "height-overflow") ||
      _hasIssue(interReport, "labels.copies", "line-overflow"),
    JSON.stringify(interReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, boundaryInput, interSource, 60);
  }, /labels\.copies/);
});

test("portable work transfer enforces additive chip and enclosing folio corner insets", () => {
  const base = _createClearedInput();
  const squareSource = _patchCornerScale(0);
  const roundedSource = _patchCornerScale(3);
  assert.equal(fixtures.report(preset, base, squareSource).ok, true);
  const squareCopyId = _getBounds(base, squareSource, "artifacts.0.copy.id");
  const roundedCopyId = _getBounds(base, roundedSource, "artifacts.0.copy.id");
  assert.ok(
    roundedCopyId.x + roundedCopyId.width < squareCopyId.x + squareCopyId.width,
    "scaled chip and enclosing folio corners shrink copy id available width additively",
  );
  const squareCover = _getBounds(base, squareSource, "artifacts.0.cover.label");
  const roundedCover = _getBounds(
    base,
    roundedSource,
    "artifacts.0.cover.label",
  );
  assert.ok(
    roundedCover.x > squareCover.x &&
      roundedCover.x + roundedCover.width < squareCover.x + squareCover.width,
    "scaled folio cover corner radius shrinks cover manifest available width additively",
  );
});

test("portable work transfer enforces obstacle-free vertical clearance between source heading and originals caption", () => {
  const base = _createClearedInput();
  const headingInput: Input = {
    ...base,
    tools: {
      ...base.tools,
      source: "WWWWWWW WWWWWWW WWWWWWW",
    },
  };
  const compactSource = fixtures.patchDataText({
    font: "inter",
    lineHeight: 1.4,
    weight: 700,
    letterSpacing: 0.35,
  });
  const tallSource = fixtures.patchDataText({
    font: "inter",
    lineHeight: 2.3,
    weight: 700,
    letterSpacing: 0.35,
  });
  const passReport = fixtures.report(preset, headingInput, compactSource);
  assert.equal(passReport.ok, true, JSON.stringify(passReport.issues));
  const failReport = fixtures.report(preset, headingInput, tallSource);
  assert.equal(failReport.ok, false);
  assert.ok(
    _hasIssue(failReport, "tools.source", "height-overflow") &&
      _hasIssue(failReport, "labels.originals", "height-overflow"),
    JSON.stringify(failReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, headingInput, tallSource, 150);
  }, /tools\.source|labels\.originals/);
});

test("portable work transfer tightens example footer against scaled bench strokes and detects owner-hand overlap", () => {
  const clearedInput = _createClearedInput();
  const baseSource = fixtures.theme("inter");
  const heavySource = _patchHeavyBenchStroke();
  assert.equal(fixtures.report(preset, clearedInput, baseSource).ok, true);
  const baseExample = _getBounds(clearedInput, baseSource, "labels.example");
  const heavyExample = _getBounds(clearedInput, heavySource, "labels.example");
  assert.ok(
    heavyExample.y > baseExample.y && Math.abs(heavyExample.y - 568) < 1e-6,
    `expected example top ${heavyExample.y} to match heavy bench bottom 568`,
  );

  const overlappingInput = stockContracts[preset].defaultInput;
  const handOverlapReport = fixtures.report(
    preset,
    overlappingInput,
    baseSource,
  );
  assert.equal(handOverlapReport.ok, false);
  assert.ok(
    _hasIssue(handOverlapReport, "artifacts.0.copy.label", "height-overflow"),
    JSON.stringify(handOverlapReport.issues),
  );
});

function _createStaggerTheme(
  tempo: number,
  staggerScale: number,
): VideoThemeSource {
  return fixtures.patchTheme({
    patch: {
      other: {
        video: {
          atomic: {
            tempo: { selected: tempo },
            multiplier: { selectedStagger: staggerScale },
          },
          semantic: {
            motion: {
              tempo: "$atomic.tempo.selected",
              staggerScale: "$atomic.multiplier.selectedStagger",
            },
          },
        },
      },
    },
  });
}

test("portable work transfer rejects partially occluded copy labels under a closed folio cover", () => {
  const partialCoverInput: Input = {
    ...stockContracts[preset].defaultInput,
    transferState: "awaiting-open",
    showIdentityTabs: false,
    artifacts: [
      { id: "a", label: "NOTES", kind: "note" },
      { id: "b", label: "SHEET DATA", kind: "sheet" },
    ],
  };
  const controlSource = _createStaggerTheme(1, 1);
  const passReport = fixtures.report(preset, partialCoverInput, controlSource);
  assert.equal(passReport.ok, true, JSON.stringify(passReport.issues));
  assert.doesNotThrow(() => {
    return fixtures.render(preset, partialCoverInput, controlSource, 105);
  });

  const stagger3Source = _createStaggerTheme(1, 3);
  const partialFail = fixtures.report(
    preset,
    partialCoverInput,
    stagger3Source,
  );
  assert.equal(partialFail.ok, false);
  assert.ok(
    partialFail.issues.some((issue) => {
      return issue.slotId === "artifacts.1.copy.label";
    }),
    JSON.stringify(partialFail.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, partialCoverInput, stagger3Source, 105);
  }, /artifacts\.1\.copy\.label/);

  const baseDense = stockContracts[preset].fixtures[2].input;
  const awaitingDense: Input = {
    ...baseDense,
    transferState: "awaiting-open",
  };
  const slowStaggerSource = _createStaggerTheme(0.8, 3);
  const timeline = getTransferTimelineFromTheme(
    awaitingDense,
    makeResolvedVideoThemeFromSource(slowStaggerSource),
  );
  const visibleCopy3Poses = getVisibleTransferCopyPoses(timeline, 3);
  assert.equal(
    visibleCopy3Poses.filter((pose) => {
      return pose.isCoverClosed && pose.copyXs[3] < pose.folioX;
    }).length,
    49,
  );
  const denseFail = fixtures.report(preset, awaitingDense, slowStaggerSource);
  assert.equal(denseFail.ok, false);
  assert.ok(
    denseFail.issues.some((issue) => {
      return issue.slotId === "artifacts.3.copy.label";
    }),
    JSON.stringify(denseFail.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, awaitingDense, slowStaggerSource, 154);
  });
});
