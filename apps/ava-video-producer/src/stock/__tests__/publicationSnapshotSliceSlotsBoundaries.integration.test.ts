/** Publication Snapshot Slice face, corner, underline, and clearance bounds. */
import assert from "node:assert/strict";
import test from "node:test";
import { stockContracts } from "../registry/stockContracts";
import { PluginTransferSnapshotLeakFixtures as fixtures } from "./PluginTransferSnapshotLeakFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type {
  StockTextRectangle,
  TextFitReport,
} from "../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../presets/PublicationSnapshotSlice/PublicationSnapshotSlice.schema";

const preset = "publication-snapshot-slice";

function _createClearedInput(): Input {
  const base = stockContracts[preset].defaultInput;
  return {
    ...base,
    publication: {
      ...base.publication,
      label: "SAMPLE VIEW",
    },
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
          atomic: { multiplier: { selected: scale } },
          semantic: {
            corner: {
              cell: "$radius.xl",
              scale: "$atomic.multiplier.selected",
            },
          },
        },
      },
    },
  });
}

function _patchHeavyEmphasisStroke(): VideoThemeSource {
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
              emphasis: "$atomic.strokeWidth.max",
              scale: "$atomic.multiplier.triple",
            },
          },
        },
      },
    },
  });
}

test("publication snapshot slice admits JetBrains Mono and rejects Inter on the same wrapped column heading face boundary", () => {
  const dense = stockContracts[preset].fixtures[2].input;
  const boundaryInput: Input = {
    ...dense,
    table: {
      ...dense.table,
      columns: dense.table.columns.map((column, index) => {
        return index === 0
          ? { ...column, label: "WWWW WWWW WWWW WWW" }
          : column;
      }),
    },
  };
  const monoSource = fixtures.theme("jetbrainsMono");
  const interSource = fixtures.theme("inter");
  const monoReport = fixtures.report(preset, boundaryInput, monoSource);
  assert.equal(monoReport.ok, true, JSON.stringify(monoReport.issues));
  assert.doesNotThrow(() => {
    return fixtures.render(preset, boundaryInput, monoSource, 57);
  });
  const interReport = fixtures.report(preset, boundaryInput, interSource);
  assert.equal(interReport.ok, false);
  assert.ok(
    _hasIssue(interReport, "snapshot.columns.3.label", "height-overflow"),
    JSON.stringify(interReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, boundaryInput, interSource, 57);
  }, /snapshot\.columns\.3\.label/);
});

test("publication snapshot slice enforces additive published-frame corner insets across publication label and headings", () => {
  const base = _createClearedInput();
  const squareSource = _patchCornerScale(0);
  const roundedSource = _patchCornerScale(3);
  assert.equal(fixtures.report(preset, base, squareSource).ok, true);
  const squareLabel = _getBounds(base, squareSource, "publication.label");
  const roundedLabel = _getBounds(base, roundedSource, "publication.label");
  assert.ok(
    roundedLabel.x > squareLabel.x &&
      roundedLabel.x + roundedLabel.width < squareLabel.x + squareLabel.width,
    "scaled PublishedSnapshotFrame corner shrinks publication.label width additively",
  );
  const squareHeading = _getBounds(
    base,
    squareSource,
    "snapshot.columns.0.label",
  );
  const roundedHeading = _getBounds(
    base,
    roundedSource,
    "snapshot.columns.0.label",
  );
  assert.ok(
    roundedHeading.x > squareHeading.x,
    "scaled PublishedSnapshotFrame corner shrinks snapshot heading left edge additively",
  );
});

test("publication snapshot slice enforces obstacle-free vertical clearance between revision and audience labels", () => {
  const base = _createClearedInput();
  const footerInput: Input = {
    ...base,
    publication: {
      ...base.publication,
      revision: "WWWWWWWWWWWW WWWWWWWWWWW",
    },
  };
  const compactSource = fixtures.patchDataText({
    font: "inter",
    lineHeight: 1.4,
    weight: 700,
    letterSpacing: 0.4,
  });
  const tallSource = fixtures.patchDataText({
    font: "inter",
    lineHeight: 2.4,
    weight: 700,
    letterSpacing: 0.4,
  });
  const passReport = fixtures.report(preset, footerInput, compactSource);
  assert.equal(passReport.ok, true, JSON.stringify(passReport.issues));
  const failReport = fixtures.report(preset, footerInput, tallSource);
  assert.equal(failReport.ok, false);
  assert.ok(
    _hasIssue(failReport, "publication.revision", "height-overflow") &&
      _hasIssue(failReport, "publication.audience", "height-overflow"),
    JSON.stringify(failReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, footerInput, tallSource, 150);
  }, /publication\.(revision|audience)/);
});

test("publication snapshot slice tightens liveEdit bounds against the scaled write-cue underline", () => {
  const base = _createClearedInput();
  const baseSource = fixtures.theme("inter");
  const heavySource = _patchHeavyEmphasisStroke();
  assert.equal(fixtures.report(preset, base, baseSource).ok, true);
  const baseEdit = _getBounds(base, baseSource, "liveEdit.value");
  const heavyEdit = _getBounds(base, heavySource, "liveEdit.value");
  const expectedUnderlineTop = 240 + 66 - 18;
  assert.ok(
    heavyEdit.y + heavyEdit.height < baseEdit.y + baseEdit.height &&
      Math.abs(heavyEdit.y + heavyEdit.height - expectedUnderlineTop) < 1e-6,
    `expected edit bottom ${heavyEdit.y + heavyEdit.height} to match heavy underline top ${expectedUnderlineTop}`,
  );
});
