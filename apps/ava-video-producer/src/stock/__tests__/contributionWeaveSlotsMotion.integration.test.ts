/** Contribution Weave motion easing, tempo, stagger, and rough-box checks. */
import assert from "node:assert/strict";
import test from "node:test";
import { stockContracts } from "../registry/stockContracts";
import { PanelJigTableWeaveFixtures as fixtures } from "./PanelJigTableWeaveFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type { TextFitReport } from "../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../presets/ContributionWeave/ContributionWeave.schema";

const preset = "contribution-weave";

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
  kind: "entrance" | "travel" | "reveal",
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
              reveal: { easing: "$atomic.easing.overshoot" },
            },
          },
        },
      },
    },
  });
}

test("contribution weave guards entrance, travel, and reveal easing even when contributor ends are off", () => {
  const noEndsInput: Input = {
    ...stockContracts[preset].defaultInput,
    showContributorEnds: false,
  };
  (["entrance", "travel", "reveal"] as const).forEach((kind) => {
    const source = _patchOvershoot(kind);
    const report = fixtures.report(preset, noEndsInput, source);
    assert.equal(report.ok, false);
    assert.ok(
      _hasUnsupportedGeometry(
        report,
        "warp.0.label",
        `motion.${kind}.easing`,
      ) &&
        _hasUnsupportedGeometry(report, "copy.result", `motion.${kind}.easing`),
      `${kind}:${JSON.stringify(report.issues)}`,
    );
    assert.throws(() => {
      return fixtures.render(preset, noEndsInput, source, 60);
    });
  });

  [
    { tempo: 0.8, staggerScale: 0 },
    { tempo: 1.5, staggerScale: 3 },
  ].forEach(({ tempo, staggerScale }) => {
    const source = _patchTempoStagger(tempo, staggerScale);
    const report = fixtures.report(preset, noEndsInput, source);
    assert.equal(report.ok, true, JSON.stringify(report.issues));
    [18, 60, 150].forEach((frame) => {
      assert.doesNotThrow(() => {
        return fixtures.render(preset, noEndsInput, source, frame);
      });
    });
  });
});

test("contribution weave attributes rough box on loom-adjacent slots while admitting clipped pattern stripes and Classic", () => {
  const input = stockContracts[preset].defaultInput;
  const roughBox = fixtures.patchTheme({
    patch: {
      other: {
        video: { semantic: { sketch: { box: "$sketch.profile.rough" } } },
      },
    },
  });
  const roughBoxReport = fixtures.report(preset, input, roughBox);
  assert.equal(roughBoxReport.ok, false);
  assert.ok(
    _hasUnsupportedGeometry(roughBoxReport, "warp.0.label", "sketch.box") &&
      _hasUnsupportedGeometry(roughBoxReport, "weft.0.label", "sketch.box") &&
      _hasUnsupportedGeometry(roughBoxReport, "copy.result", "sketch.box") &&
      !_hasUnsupportedGeometry(roughBoxReport, "copy.example", "sketch.box"),
    JSON.stringify(roughBoxReport.issues),
  );

  const roughShape = fixtures.patchTheme({
    patch: {
      other: {
        video: { semantic: { sketch: { shape: "$sketch.profile.rough" } } },
      },
    },
  });
  assert.equal(fixtures.report(preset, input, roughShape).ok, true);

  const classicExtreme = _createClassicExtremeTheme();
  assert.equal(fixtures.report(preset, input, classicExtreme).ok, true);
  assert.doesNotThrow(() => {
    return fixtures.render(preset, input, classicExtreme, 60);
  });
});
