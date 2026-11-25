/** Portable Work Transfer motion easing, tempo, and rough checks. */
import assert from "node:assert/strict";
import test from "node:test";
import { makeResolvedVideoThemeFromSource } from "../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import { getTransferTimelineFromTheme } from "../presets/PortableWorkTransfer/PortableWorkTransferTextGeometry";
import { stockContracts } from "../registry/stockContracts";
import { PluginTransferSnapshotLeakFixtures as fixtures } from "./PluginTransferSnapshotLeakFixtures";
import type { TextFitReport } from "../contracts/stockTextLayout/stockTextLayout.types";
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

test("portable work transfer rejects uncertified travel easing while admitting valid tempo and staggerScale", () => {
  const input = _createClearedInput();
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
  const travelReport = fixtures.report(preset, input, travelOvershoot);
  assert.equal(travelReport.ok, false);
  assert.ok(
    _hasUnsupportedGeometry(
      travelReport,
      "artifacts.0.copy.label",
      "motion.travel.easing",
    ) &&
      _hasUnsupportedGeometry(
        travelReport,
        "labels.portable",
        "motion.travel.easing",
      ),
    JSON.stringify(travelReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, input, travelOvershoot, 100);
  });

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
    const report = fixtures.report(preset, input, source);
    assert.equal(
      report.ok,
      true,
      `${tempo}/${staggerScale}:${JSON.stringify(report.issues)}`,
    );
    [24, 100, 150].forEach((frame) => {
      assert.doesNotThrow(() => {
        return fixtures.render(preset, input, source, frame);
      });
    });
  });
});

test("portable work transfer attributes rough box and rough shape while preserving Classic admission", () => {
  const input = _createClearedInput();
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
    _hasUnsupportedGeometry(
      roughBoxReport,
      "artifacts.0.copy.label",
      "sketch.box",
    ) &&
      _hasUnsupportedGeometry(
        roughBoxReport,
        "artifacts.0.cover.label",
        "sketch.box",
      ) &&
      !_hasUnsupportedGeometry(roughBoxReport, "tools.source", "sketch.box"),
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
      "labels.example",
      "sketch.shape",
    ) &&
      _hasUnsupportedGeometry(
        roughShapeReport,
        "artifacts.0.original.label",
        "sketch.shape",
      ) &&
      !_hasUnsupportedGeometry(
        roughShapeReport,
        "tools.source",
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

test("portable work transfer matches Motion.ramp for zero-duration panel opening", () => {
  const input = _createClearedInput();
  const zeroPanelSource = fixtures.patchTheme({
    font: "inter",
    patch: {
      other: {
        video: {
          atomic: { duration: { instant: 0 } },
          semantic: {
            motion: {
              panel: "$atomic.duration.instant",
            },
          },
        },
      },
    },
  });
  const resolved = makeResolvedVideoThemeFromSource(zeroPanelSource);
  const timeline = getTransferTimelineFromTheme(input, resolved);
  assert.equal(
    timeline.every((pose) => {
      return pose.opening === 1 && !pose.isCoverClosed;
    }),
    true,
  );
  const report = fixtures.report(preset, input, zeroPanelSource);
  assert.equal(report.ok, true, JSON.stringify(report.issues));
  [0, 100, 150].forEach((frame) => {
    assert.doesNotThrow(() => {
      return fixtures.render(preset, input, zeroPanelSource, frame);
    });
  });
});
