/** Pooled Donor Allocation easing, tempo, stagger, and rough-profile checks. */

import assert from "node:assert/strict";
import test from "node:test";
import { stockContracts } from "../registry/stockContracts";
import { SupportAllocationAlignmentGisFixtures as fixtures } from "./SupportAllocationAlignmentGisFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type { TextFitReport } from "../contracts/stockTextLayout/stockTextLayout.types";

const preset = "pooled-donor-allocation";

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
  kind: "travel" | "entrance" | "reveal" | "exit",
): VideoThemeSource {
  return fixtures.patchTheme({
    patch: {
      other: {
        video: {
          atomic: {
            easing: { overshoot: [0.3, 2, 0.6, 2] },
            multiplier: { zero: 0 },
          },
          semantic: {
            motion: {
              easingProfile: "authored",
              staggerScale: "$atomic.multiplier.zero",
              [kind]: { easing: "$atomic.easing.overshoot" },
            },
          },
        },
      },
    },
  });
}

function _patchTempoZeroStagger(tempo: number): VideoThemeSource {
  return fixtures.patchTheme({
    patch: {
      other: {
        video: {
          atomic: {
            tempo: { selected: tempo },
            multiplier: { zero: 0 },
          },
          semantic: {
            motion: {
              tempo: "$atomic.tempo.selected",
              staggerScale: "$atomic.multiplier.zero",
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
        video: {
          atomic: { multiplier: { zero: 0 } },
          semantic: {
            motion: { staggerScale: "$atomic.multiplier.zero" },
            sketch: { [kind]: "$sketch.profile.rough" },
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
              travel: { easing: "$atomic.easing.overshoot" },
              entrance: { easing: "$atomic.easing.overshoot" },
              reveal: { easing: "$atomic.easing.overshoot" },
              exit: { easing: "$atomic.easing.overshoot" },
            },
          },
        },
      },
    },
  });
}

test("pooled donor allocation guards travel, entrance, reveal, and exit easings while admitting valid tempos", () => {
  const input = stockContracts[preset].fixtures[1].input;
  (["travel", "entrance", "reveal", "exit"] as const).forEach((kind) => {
    const source = _patchOvershoot(kind);
    const report = fixtures.report(preset, input, source);
    assert.equal(report.ok, false);
    assert.ok(
      _hasUnsupportedGeometry(
        report,
        "scenarioCaption",
        `motion.${kind}.easing`,
      ) &&
        _hasUnsupportedGeometry(
          report,
          "tokens.0.0.mark",
          `motion.${kind}.easing`,
        ),
      `${kind}:${JSON.stringify(report.issues)}`,
    );
    assert.throws(() => {
      return fixtures.render(preset, input, source, 72);
    });
  });

  [0.8, 1.5].forEach((tempo) => {
    const source = _patchTempoZeroStagger(tempo);
    const report = fixtures.report(preset, input, source);
    assert.equal(report.ok, true, JSON.stringify(report.issues));
    [24, 52, 70, 150].forEach((frame) => {
      assert.doesNotThrow(() => {
        return fixtures.render(preset, input, source, frame);
      });
    });
  });
});

test("pooled donor allocation attributes rough box on pool slots and rough shape on tokens while admitting Classic", () => {
  const input = stockContracts[preset].fixtures[1].input;
  const roughBox = fixtures.report(preset, input, _patchRoughSketch("box"));
  assert.equal(roughBox.ok, false);
  assert.ok(
    _hasUnsupportedGeometry(roughBox, "labels.pool", "sketch.box") &&
      _hasUnsupportedGeometry(roughBox, "pool.remaining", "sketch.box") &&
      _hasUnsupportedGeometry(
        roughBox,
        "contributions.0.donorLabel",
        "sketch.box",
      ) &&
      _hasUnsupportedGeometry(
        roughBox,
        "contributions.1.donorLabel",
        "sketch.box",
      ) &&
      !_hasUnsupportedGeometry(roughBox, "tokens.0.0.mark", "sketch.box"),
    JSON.stringify(roughBox.issues),
  );

  const roughShape = fixtures.report(preset, input, _patchRoughSketch("shape"));
  assert.equal(roughShape.ok, false);
  assert.ok(
    _hasUnsupportedGeometry(roughShape, "tokens.0.0.mark", "sketch.shape") &&
      _hasUnsupportedGeometry(roughShape, "requests.0.label", "sketch.shape"),
    JSON.stringify(roughShape.issues),
  );

  const classicExtreme = _createClassicExtremeTheme();
  assert.equal(
    fixtures.report(preset, stockContracts[preset].defaultInput, classicExtreme)
      .ok,
    true,
  );
  assert.doesNotThrow(() => {
    return fixtures.render(
      preset,
      stockContracts[preset].defaultInput,
      classicExtreme,
      96,
    );
  });
});
