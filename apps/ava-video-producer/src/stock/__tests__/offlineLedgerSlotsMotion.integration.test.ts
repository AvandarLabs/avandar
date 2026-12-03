/** Offline Ledger motion easing, tempo, and rough-profile checks. */

import assert from "node:assert/strict";
import test from "node:test";
import { stockContracts } from "../registry/stockContracts";
import { JournalParameterOfflinePocketFixtures as fixtures } from "./JournalParameterOfflinePocketFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type { TextFitReport } from "../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../presets/OfflineLedger/OfflineLedger.schema";

const preset = "offline-ledger";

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

function _patchOvershoot(
  kind: "exit" | "reveal" | "entrance",
): VideoThemeSource {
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

function _patchRoughSketch(kind: "box" | "shape"): VideoThemeSource {
  return fixtures.patchTheme({
    patch: {
      other: {
        video: { semantic: { sketch: { [kind]: "$sketch.profile.rough" } } },
      },
    },
  });
}

function _patchTempo(tempo: number): VideoThemeSource {
  return fixtures.patchTheme({
    patch: {
      other: {
        video: {
          atomic: { tempo: { selected: tempo } },
          semantic: { motion: { tempo: "$atomic.tempo.selected" } },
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
              exit: { easing: "$atomic.easing.overshoot" },
              reveal: { easing: "$atomic.easing.overshoot" },
              entrance: { easing: "$atomic.easing.overshoot" },
            },
          },
        },
      },
    },
  });
}

test("offline ledger guards exit, reveal, and entrance easing even when impressions are hidden", () => {
  const noImpressionsInput: Input = {
    ...stockContracts[preset].defaultInput,
    showStorageImpressions: false,
  };
  (["exit", "reveal", "entrance"] as const).forEach((kind) => {
    const source = _patchOvershoot(kind);
    const report = fixtures.report(preset, noImpressionsInput, source);
    assert.equal(report.ok, false);
    assert.ok(
      _hasUnsupportedGeometry(
        report,
        "surfaceLabel",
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
      return fixtures.render(preset, noImpressionsInput, source, 60);
    });
  });

  [0.8, 1.5].forEach((tempo) => {
    const source = _patchTempo(tempo);
    const report = fixtures.report(preset, noImpressionsInput, source);
    assert.equal(report.ok, true, JSON.stringify(report.issues));
    [18, 50, 150].forEach((frame) => {
      assert.doesNotThrow(() => {
        return fixtures.render(preset, noImpressionsInput, source, frame);
      });
    });
  });
});

test("offline ledger attributes rough box and rough shape accurately while admitting Classic", () => {
  const input = stockContracts[preset].defaultInput;
  const roughBoxReport = fixtures.report(
    preset,
    input,
    _patchRoughSketch("box"),
  );
  assert.equal(roughBoxReport.ok, false);
  assert.ok(
    _hasUnsupportedGeometry(roughBoxReport, "surfaceLabel", "sketch.box") &&
      _hasUnsupportedGeometry(
        roughBoxReport,
        "entries.0.label",
        "sketch.box",
      ) &&
      !_hasUnsupportedGeometry(roughBoxReport, "copy.retained", "sketch.box"),
    JSON.stringify(roughBoxReport.issues),
  );
  const roughShapeReport = fixtures.report(
    preset,
    input,
    _patchRoughSketch("shape"),
  );
  assert.equal(roughShapeReport.ok, false);
  assert.ok(
    _hasUnsupportedGeometry(roughShapeReport, "surfaceLabel", "sketch.shape") &&
      _hasUnsupportedGeometry(
        roughShapeReport,
        "entries.0.label",
        "sketch.shape",
      ) &&
      !_hasUnsupportedGeometry(
        roughShapeReport,
        "copy.connected",
        "sketch.shape",
      ),
    JSON.stringify(roughShapeReport.issues),
  );
  const classicExtreme = _createClassicExtremeTheme();
  assert.equal(fixtures.report(preset, input, classicExtreme).ok, true);
  assert.doesNotThrow(() => {
    return fixtures.render(preset, input, classicExtreme, 60);
  });
});

test("offline ledger attributes rough box and laptop shape to copy.retained when copy.storage is blank", () => {
  const base = stockContracts[preset].defaultInput;
  const blankStorageLaptop: Input = {
    ...base,
    deviceShape: "laptop",
    copy: { ...base.copy, storage: " " },
  };
  const roughBoxReport = fixtures.report(
    preset,
    blankStorageLaptop,
    _patchRoughSketch("box"),
  );
  const roughShapeReport = fixtures.report(
    preset,
    blankStorageLaptop,
    _patchRoughSketch("shape"),
  );
  assert.ok(
    _hasUnsupportedGeometry(roughBoxReport, "copy.retained", "sketch.box"),
    JSON.stringify(roughBoxReport.issues),
  );
  assert.ok(
    _hasUnsupportedGeometry(roughShapeReport, "copy.retained", "sketch.shape"),
    JSON.stringify(roughShapeReport.issues),
  );
});
