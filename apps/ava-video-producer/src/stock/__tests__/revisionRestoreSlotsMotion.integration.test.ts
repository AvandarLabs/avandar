/** Revision Restore motion easing, tempo, stagger, and rough-profile checks. */
import assert from "node:assert/strict";
import test from "node:test";
import { stockContracts } from "../registry/stockContracts";
import { PriorityRejectRevisionScheduleFixtures as fixtures } from "./PriorityRejectRevisionScheduleFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type { TextFitReport } from "../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../presets/RevisionRestore/RevisionRestore.schema";

const preset = "revision-restore";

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
              reveal: { easing: "$atomic.easing.overshoot" },
            },
          },
        },
      },
    },
  });
}

test("revision restore guards travel and reveal easing across toggles and admits valid tempos", () => {
  const minimalTogglesInput = stockContracts[preset].fixtures[3].input;
  (["travel", "reveal"] as const).forEach((kind) => {
    const source = _patchOvershoot(kind);
    const report = fixtures.report(preset, minimalTogglesInput, source);
    assert.equal(report.ok, false);
    assert.ok(
      _hasUnsupportedGeometry(
        report,
        "artifactLabel",
        `motion.${kind}.easing`,
      ) &&
        _hasUnsupportedGeometry(
          report,
          "current.content.0",
          `motion.${kind}.easing`,
        ),
      `${kind}:${JSON.stringify(report.issues)}`,
    );
    assert.throws(() => {
      return fixtures.render(preset, minimalTogglesInput, source, 90);
    });
  });

  [
    { tempo: 0.8, staggerScale: 0 },
    { tempo: 1.5, staggerScale: 3 },
  ].forEach(({ tempo, staggerScale }) => {
    const source = _patchTempoStagger(tempo, staggerScale);
    const report = fixtures.report(preset, minimalTogglesInput, source);
    assert.equal(report.ok, true, JSON.stringify(report.issues));
    [36, 90, 150].forEach((frame) => {
      assert.doesNotThrow(() => {
        return fixtures.render(preset, minimalTogglesInput, source, frame);
      });
    });
  });
});

function _patchRoughShape(): VideoThemeSource {
  return fixtures.patchTheme({
    patch: {
      other: {
        video: { semantic: { sketch: { shape: "$sketch.profile.rough" } } },
      },
    },
  });
}

test("revision restore attributes toggle-sensitive rough shape while admitting Classic extremes", () => {
  const input = stockContracts[preset].defaultInput;
  const noNotchesInput: Input = { ...input, showChangedLines: false };
  const roughShape = _patchRoughShape();
  const withNotches = fixtures.report(preset, input, roughShape);
  assert.equal(withNotches.ok, false);
  assert.ok(
    _hasUnsupportedGeometry(withNotches, "current.content.0", "sketch.shape") &&
      _hasUnsupportedGeometry(
        withNotches,
        "statusLabels.history",
        "sketch.shape",
      ) &&
      !_hasUnsupportedGeometry(withNotches, "artifactLabel", "sketch.shape"),
    JSON.stringify(withNotches.issues),
  );
  const withoutNotches = fixtures.report(preset, noNotchesInput, roughShape);
  assert.ok(
    !_hasUnsupportedGeometry(
      withoutNotches,
      "current.content.0",
      "sketch.shape",
    ) &&
      _hasUnsupportedGeometry(
        withoutNotches,
        "statusLabels.history",
        "sketch.shape",
      ),
  );
  const classicExtreme = _createClassicExtremeTheme();
  assert.equal(fixtures.report(preset, input, classicExtreme).ok, true);
  assert.doesNotThrow(() => {
    return fixtures.render(preset, input, classicExtreme, 150);
  });
});
