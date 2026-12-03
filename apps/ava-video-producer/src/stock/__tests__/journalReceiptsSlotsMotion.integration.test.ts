/** Journal Receipts motion easing, tempo, stagger, and rough-shape checks. */

import assert from "node:assert/strict";
import test from "node:test";
import { stockContracts } from "../registry/stockContracts";
import { JournalParameterOfflinePocketFixtures as fixtures } from "./JournalParameterOfflinePocketFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type { TextFitReport } from "../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../presets/JournalReceipts/JournalReceipts.schema";

const preset = "journal-receipts";

function _hasUnsupportedGeometry(
  report: TextFitReport,
  slotId: string,
  field: string,
): boolean {
  return report.issues.some((issue) => {
    return (
      issue.slotId === slotId &&
      issue.reason === "unsupported-geometry" &&
      issue.field === field
    );
  });
}

function _patchOvershoot(kind: "entrance" | "travel"): VideoThemeSource {
  return fixtures.patchTheme({
    patch: {
      other: {
        video: {
          atomic: { easing: { overshoot: [0.3, 2, 0.6, 2] } },
          semantic: {
            motion: {
              easingProfile: "authored",
              [kind]: { easing: "$atomic.easing.overshoot" },
            },
          },
        },
      },
    },
  });
}

function _patchTempoStagger(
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

function _createClassicExtremeTheme(): VideoThemeSource {
  return fixtures.patchTheme({
    font: "arial",
    patch: {
      other: {
        video: {
          atomic: {
            multiplier: { triple: 3 },
            tempo: { slow: 0.8 },
            easing: { overshoot: [0.3, -1, 0.6, 2] },
          },
          semantic: {
            sketch: {
              box: "$sketch.profile.rough",
              shape: "$sketch.profile.rough",
            },
            stroke: { scale: "$atomic.multiplier.triple" },
            motion: {
              easingProfile: "authored",
              tempo: "$atomic.tempo.slow",
              entrance: { easing: "$atomic.easing.overshoot" },
              travel: { easing: "$atomic.easing.overshoot" },
            },
          },
        },
      },
    },
  });
}

function _assertTempoAndStagger(verticalInput: Readonly<Input>): void {
  const collapsed = _patchTempoStagger(0.8, 0);
  const overlapReport = fixtures.report(preset, verticalInput, collapsed);
  assert.equal(overlapReport.ok, false);
  assert.ok(
    overlapReport.issues.some((issue) => {
      return (
        issue.slotId === "receipts.0.label" &&
        issue.reason === "height-overflow"
      );
    }),
    JSON.stringify(overlapReport.issues),
  );
  const singleReceipt: Input = {
    ...verticalInput,
    receipts: [verticalInput.receipts[0]],
  };
  [
    { input: singleReceipt, source: collapsed },
    { input: verticalInput, source: _patchTempoStagger(1.5, 3) },
  ].forEach(({ input, source }) => {
    const report = fixtures.report(preset, input, source);
    assert.equal(report.ok, true, JSON.stringify(report.issues));
    [18, 60, 150].forEach((frame) => {
      assert.doesNotThrow(() => {
        return fixtures.render(preset, input, source, frame);
      });
    });
  });
}

test("journal receipts guards entrance and travel easing even when no receipts are supplied", () => {
  const noReceiptsInput = stockContracts[preset].fixtures[1].input;
  (["entrance", "travel"] as const).forEach((kind) => {
    const source = _patchOvershoot(kind);
    const report = fixtures.report(preset, noReceiptsInput, source);
    assert.equal(report.ok, false);
    assert.ok(
      _hasUnsupportedGeometry(
        report,
        "copy.journal",
        `motion.${kind}.easing`,
      ) &&
        _hasUnsupportedGeometry(
          report,
          "entries.0.label",
          `motion.${kind}.easing`,
        ),
      `${kind}:${JSON.stringify(report.issues)}`,
    );
    assert.throws(() => {
      return fixtures.render(preset, noReceiptsInput, source, 60);
    });
  });

  _assertTempoAndStagger({
    ...stockContracts[preset].defaultInput,
    foldDirection: "vertical",
  });
});

test("journal receipts attributes rough shape on all slots while admitting rough box and Classic", () => {
  const verticalInput: Input = {
    ...stockContracts[preset].defaultInput,
    foldDirection: "vertical",
  };
  const roughShape = fixtures.patchTheme({
    patch: {
      other: {
        video: { semantic: { sketch: { shape: "$sketch.profile.rough" } } },
      },
    },
  });
  const roughShapeReport = fixtures.report(preset, verticalInput, roughShape);
  assert.equal(roughShapeReport.ok, false);
  assert.ok(
    _hasUnsupportedGeometry(roughShapeReport, "copy.journal", "sketch.shape") &&
      _hasUnsupportedGeometry(
        roughShapeReport,
        "entries.0.label",
        "sketch.shape",
      ) &&
      _hasUnsupportedGeometry(
        roughShapeReport,
        "receipts.0.label",
        "sketch.shape",
      ),
    JSON.stringify(roughShapeReport.issues),
  );

  const roughBox = fixtures.patchTheme({
    patch: {
      other: {
        video: { semantic: { sketch: { box: "$sketch.profile.rough" } } },
      },
    },
  });
  assert.equal(fixtures.report(preset, verticalInput, roughBox).ok, true);

  const classicExtreme = _createClassicExtremeTheme();
  assert.equal(fixtures.report(preset, verticalInput, classicExtreme).ok, true);
  assert.doesNotThrow(() => {
    return fixtures.render(preset, verticalInput, classicExtreme, 60);
  });
});
