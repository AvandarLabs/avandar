/** Minimum Count Map Suppression motion, tempo, and sketch geometry checks. */

import assert from "node:assert/strict";
import test from "node:test";
import { stockContracts } from "../registry/stockContracts";
import { SuppressionReconnectClinicRevisitsFixtures as fixtures } from "./SuppressionReconnectClinicRevisitsFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type { TextFitReport } from "../contracts/stockTextLayout/stockTextLayout.types";

const preset = "minimum-count-map-suppression";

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

function _patchOvershoot(kind: "reveal" | "travel"): VideoThemeSource {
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

function _patchSketch(kind: "box" | "shape"): VideoThemeSource {
  return fixtures.patchTheme({
    patch: {
      other: {
        video: { semantic: { sketch: { [kind]: "$sketch.profile.rough" } } },
      },
    },
  });
}

function _createClassicExtreme(): VideoThemeSource {
  return fixtures.patchTheme({
    font: "arial",
    patch: {
      other: {
        video: {
          atomic: {
            tempo: { slow: 0.8 },
            easing: { overshoot: [0.3, -1, 0.6, 2] },
          },
          semantic: {
            sketch: {
              box: "$sketch.profile.rough",
              shape: "$sketch.profile.rough",
            },
            motion: {
              easingProfile: "authored",
              tempo: "$atomic.tempo.slow",
              reveal: { easing: "$atomic.easing.overshoot" },
              travel: { easing: "$atomic.easing.overshoot" },
            },
          },
        },
      },
    },
  });
}

test("minimum count map suppression guards travel and shutter reveal easing while admitting valid tempos", () => {
  const defaultInput = stockContracts[preset].defaultInput;
  (["travel", "reveal"] as const).forEach((kind) => {
    const source = _patchOvershoot(kind);
    const report = fixtures.report(preset, defaultInput, source);
    assert.equal(report.ok, false);
    assert.ok(
      _hasUnsupportedGeometry(
        report,
        "cells.1.public.count",
        `motion.${kind}.easing`,
      ) &&
        !_hasUnsupportedGeometry(
          report,
          "copy.context",
          `motion.${kind}.easing`,
        ),
      `${kind}:${JSON.stringify(report.issues)}`,
    );
    assert.throws(() => {
      return fixtures.render(preset, defaultInput, source, 121);
    });
  });
  [0.8, 1.5].forEach((tempo) => {
    const source = _patchTempo(tempo);
    const report = fixtures.report(preset, defaultInput, source);
    assert.equal(report.ok, true, JSON.stringify(report.issues));
    assert.doesNotThrow(() => {
      return fixtures.render(preset, defaultInput, source, 121);
    });
  });
});

test("minimum count map suppression attributes rough box only on box-bounded slots and admits Classic", () => {
  const defaultInput = stockContracts[preset].defaultInput;
  const boxReport = fixtures.report(preset, defaultInput, _patchSketch("box"));
  assert.equal(boxReport.ok, false);
  assert.ok(
    _hasUnsupportedGeometry(boxReport, "labels.local", "sketch.box") &&
      _hasUnsupportedGeometry(boxReport, "minimum", "sketch.box") &&
      _hasUnsupportedGeometry(boxReport, "cells.0.local.label", "sketch.box") &&
      _hasUnsupportedGeometry(
        boxReport,
        "cells.1.public.count",
        "sketch.box",
      ) &&
      !_hasUnsupportedGeometry(boxReport, "copy.context", "sketch.box") &&
      !_hasUnsupportedGeometry(boxReport, "copy.before", "sketch.box"),
    JSON.stringify(boxReport.issues),
  );
  const classicExtreme = _createClassicExtreme();
  assert.equal(fixtures.report(preset, defaultInput, classicExtreme).ok, true);
  assert.doesNotThrow(() => {
    return fixtures.render(preset, defaultInput, classicExtreme, 121);
  });
});

test("minimum count map suppression attributes rough shape only on symbol- and shutter-adjacent slots", () => {
  const defaultInput = stockContracts[preset].defaultInput;
  const shapeReport = fixtures.report(
    preset,
    defaultInput,
    _patchSketch("shape"),
  );
  assert.equal(shapeReport.ok, false);
  assert.ok(
    _hasUnsupportedGeometry(
      shapeReport,
      "cells.0.public.label",
      "sketch.shape",
    ) &&
      _hasUnsupportedGeometry(
        shapeReport,
        "cells.2.public.label",
        "sketch.shape",
      ) &&
      _hasUnsupportedGeometry(
        shapeReport,
        "cells.3.public.label",
        "sketch.shape",
      ) &&
      _hasUnsupportedGeometry(
        shapeReport,
        "cells.2.public.count",
        "sketch.shape",
      ) &&
      !_hasUnsupportedGeometry(
        shapeReport,
        "cells.1.public.label",
        "sketch.shape",
      ) &&
      !_hasUnsupportedGeometry(
        shapeReport,
        "cells.0.local.label",
        "sketch.shape",
      ),
    JSON.stringify(shapeReport.issues),
  );
});
