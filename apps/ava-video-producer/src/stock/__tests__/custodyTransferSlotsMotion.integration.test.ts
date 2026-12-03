/** Custody Transfer motion easing, tempo, and rough-profile checks. */
import assert from "node:assert/strict";
import test from "node:test";
import { stockContracts } from "../registry/stockContracts";
import { CustodyDashboardApertureDetourFixtures as fixtures } from "./CustodyDashboardApertureDetourFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type { TextFitReport } from "../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../presets/CustodyTransfer/CustodyTransfer.schema";

const preset = "custody-transfer";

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

function _patchOvershoot(kind: "travel" | "reveal"): VideoThemeSource {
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
              travel: { easing: "$atomic.easing.overshoot" },
              reveal: { easing: "$atomic.easing.overshoot" },
            },
          },
        },
      },
    },
  });
}

test("custody transfer guards travel and reveal easing even when awaiting acceptance without marker", () => {
  const waitingNoMarker: Input = {
    ...stockContracts[preset].defaultInput,
    outcome: "awaiting-acceptance",
    showResponsibilityMarker: false,
  };
  (["travel", "reveal"] as const).forEach((kind) => {
    const source = _patchOvershoot(kind);
    const report = fixtures.report(preset, waitingNoMarker, source);
    assert.equal(report.ok, false);
    assert.ok(
      _hasUnsupportedGeometry(
        report,
        "object.label",
        `motion.${kind}.easing`,
      ) &&
        _hasUnsupportedGeometry(
          report,
          "copy.waiting",
          `motion.${kind}.easing`,
        ),
      `${kind}:${JSON.stringify(report.issues)}`,
    );
    assert.throws(() => {
      return fixtures.render(preset, waitingNoMarker, source, 90);
    });
  });

  [0.8, 1.5].forEach((tempo) => {
    const source = _patchTempo(tempo);
    const report = fixtures.report(preset, waitingNoMarker, source);
    assert.equal(report.ok, true, JSON.stringify(report.issues));
    [36, 90, 150].forEach((frame) => {
      assert.doesNotThrow(() => {
        return fixtures.render(preset, waitingNoMarker, source, frame);
      });
    });
  });
});

test("custody transfer attributes rough box only on folio and baton while rough shape applies to every shape", () => {
  const folioInput = stockContracts[preset].defaultInput;
  const keyInput: Input = { ...folioInput, objectShape: "key" };
  const roughBox = fixtures.patchTheme({
    patch: {
      other: {
        video: { semantic: { sketch: { box: "$sketch.profile.rough" } } },
      },
    },
  });
  const roughBoxFolio = fixtures.report(preset, folioInput, roughBox);
  assert.equal(roughBoxFolio.ok, false);
  assert.ok(
    _hasUnsupportedGeometry(roughBoxFolio, "object.label", "sketch.box") &&
      _hasUnsupportedGeometry(roughBoxFolio, "object.details.0", "sketch.box"),
    JSON.stringify(roughBoxFolio.issues),
  );
  assert.equal(fixtures.report(preset, keyInput, roughBox).ok, true);

  const roughShape = fixtures.patchTheme({
    patch: {
      other: {
        video: { semantic: { sketch: { shape: "$sketch.profile.rough" } } },
      },
    },
  });
  const roughShapeKey = fixtures.report(preset, keyInput, roughShape);
  assert.equal(roughShapeKey.ok, false);
  assert.ok(
    _hasUnsupportedGeometry(roughShapeKey, "object.label", "sketch.shape") &&
      _hasUnsupportedGeometry(roughShapeKey, "copy.offered", "sketch.shape"),
    JSON.stringify(roughShapeKey.issues),
  );

  const classicExtreme = _createClassicExtremeTheme();
  assert.equal(fixtures.report(preset, folioInput, classicExtreme).ok, true);
  assert.doesNotThrow(() => {
    return fixtures.render(preset, folioInput, classicExtreme, 90);
  });
});
