/** Plugin Capability Install motion easing, tempo, and rough checks. */
import assert from "node:assert/strict";
import test from "node:test";
import { makeResolvedVideoThemeFromSource } from "../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import { getPluginInstallTimelineFromTheme } from "../presets/PluginCapabilityInstall/PluginCapabilityInstallTextGeometry";
import { stockContracts } from "../registry/stockContracts";
import { PluginTransferSnapshotLeakFixtures as fixtures } from "./PluginTransferSnapshotLeakFixtures";
import type { TextFitReport } from "../contracts/stockTextLayout/stockTextLayout.types";

const preset = "plugin-capability-install";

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

test("plugin capability install rejects uncertified travel and reveal easings while admitting valid tempo", () => {
  const defaultInput = stockContracts[preset].defaultInput;
  const travelOvershoot = fixtures.patchTheme({
    patch: {
      other: {
        video: {
          atomic: { easing: { overshoot: [0.3, 2, 0.6, 2] } },
          semantic: {
            motion: {
              easingProfile: "authored",
              travel: { easing: "$atomic.easing.overshoot" },
            },
          },
        },
      },
    },
  });
  const travelReport = fixtures.report(preset, defaultInput, travelOvershoot);
  assert.equal(travelReport.ok, false);
  assert.ok(
    _hasUnsupportedGeometry(
      travelReport,
      "utility.label",
      "motion.travel.easing",
    ) &&
      _hasUnsupportedGeometry(
        travelReport,
        "copy.installed",
        "motion.travel.easing",
      ),
    JSON.stringify(travelReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, defaultInput, travelOvershoot, 70);
  });

  const revealOvershoot = fixtures.patchTheme({
    patch: {
      other: {
        video: {
          atomic: { easing: { undershoot: [0.3, -1, 0.7, 1] } },
          semantic: {
            motion: {
              easingProfile: "authored",
              reveal: { easing: "$atomic.easing.undershoot" },
            },
          },
        },
      },
    },
  });
  const revealReport = fixtures.report(preset, defaultInput, revealOvershoot);
  assert.equal(revealReport.ok, false);
  assert.ok(
    _hasUnsupportedGeometry(
      revealReport,
      "installation.decisionLabel",
      "motion.reveal.easing",
    ) &&
      _hasUnsupportedGeometry(
        revealReport,
        "copy.result",
        "motion.reveal.easing",
      ),
    JSON.stringify(revealReport.issues),
  );

  [
    { tempo: 0.8, staggerScale: 0 },
    { tempo: 1.5, staggerScale: 3 },
  ].forEach(({ tempo, staggerScale }) => {
    const source = fixtures.patchTheme({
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
    const report = fixtures.report(preset, defaultInput, source);
    assert.equal(
      report.ok,
      true,
      `${tempo}/${staggerScale}:${JSON.stringify(report.issues)}`,
    );
    [24, 70, 150].forEach((frame) => {
      assert.doesNotThrow(() => {
        return fixtures.render(preset, defaultInput, source, frame);
      });
    });
  });
});

test("plugin capability install attributes rough box and rough shape while preserving Classic admission", () => {
  const input = stockContracts[preset].defaultInput;
  const roughBoxReport = fixtures.report(
    preset,
    input,
    fixtures.patchTheme({
      patch: {
        other: {
          video: {
            semantic: { sketch: { box: "$sketch.profile.rough" } },
          },
        },
      },
    }),
  );
  assert.equal(roughBoxReport.ok, false);
  assert.ok(
    _hasUnsupportedGeometry(roughBoxReport, "utility.label", "sketch.box") &&
      _hasUnsupportedGeometry(roughBoxReport, "records.0.id", "sketch.box") &&
      !_hasUnsupportedGeometry(roughBoxReport, "copy.example", "sketch.box"),
    JSON.stringify(roughBoxReport.issues),
  );

  const roughShapeReport = fixtures.report(
    preset,
    input,
    fixtures.patchTheme({
      patch: {
        other: {
          video: {
            semantic: { sketch: { shape: "$sketch.profile.rough" } },
          },
        },
      },
    }),
  );
  assert.equal(roughShapeReport.ok, false);
  assert.ok(
    _hasUnsupportedGeometry(
      roughShapeReport,
      "categories.0.label",
      "sketch.shape",
    ) &&
      _hasUnsupportedGeometry(
        roughShapeReport,
        "categories.0.count",
        "sketch.shape",
      ) &&
      !_hasUnsupportedGeometry(
        roughShapeReport,
        "copy.example",
        "sketch.shape",
      ),
    JSON.stringify(roughShapeReport.issues),
  );

  const classicExtreme = fixtures.patchTheme({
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
            corner: { scale: "$atomic.multiplier.triple" },
            stroke: { scale: "$atomic.multiplier.triple" },
            motion: {
              easingProfile: "authored",
              tempo: "$atomic.tempo.slow",
              travel: { easing: "$atomic.easing.overshoot" },
            },
          },
        },
      },
    },
  });
  assert.equal(fixtures.report(preset, input, classicExtreme).ok, true);
  assert.doesNotThrow(() => {
    return fixtures.render(preset, input, classicExtreme, 100);
  });
});

test("plugin capability install matches Motion.ramp for zero-duration reveal ramps", () => {
  const input = stockContracts[preset].defaultInput;
  const zeroDurationSource = fixtures.patchTheme({
    font: "inter",
    patch: {
      other: {
        video: {
          atomic: { duration: { instant: 0 } },
          semantic: {
            motion: {
              reveal: { duration: "$atomic.duration.instant" },
            },
          },
        },
      },
    },
  });
  const resolved = makeResolvedVideoThemeFromSource(zeroDurationSource);
  const timeline = getPluginInstallTimelineFromTheme(input, resolved);
  const frame91 = timeline.find((pose) => {
    return pose.frame === 91;
  });
  assert.ok(frame91, "timeline includes frame 91");
  assert.equal(frame91.talliesVisible, true);
  const frame0 = timeline.find((pose) => {
    return pose.frame === 0;
  });
  assert.ok(frame0, "timeline includes frame 0");
  assert.equal(frame0.talliesVisible, false);

  const report = fixtures.report(preset, input, zeroDurationSource);
  assert.equal(report.ok, true, JSON.stringify(report.issues));
  [0, 91, 150].forEach((frame) => {
    assert.doesNotThrow(() => {
      return fixtures.render(preset, input, zeroDurationSource, frame);
    });
  });
});
