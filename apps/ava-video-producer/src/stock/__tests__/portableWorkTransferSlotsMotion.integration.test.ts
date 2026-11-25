/** Portable Work Transfer motion easing, tempo, cover, and rough checks. */
import assert from "node:assert/strict";
import test from "node:test";
import { makeResolvedVideoThemeFromSource } from "../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import { getTransferTimelineFromTheme } from "../presets/PortableWorkTransfer/PortableWorkTransferTextGeometry";
import { stockContracts } from "../registry/stockContracts";
import { PluginTransferSnapshotLeakFixtures as fixtures } from "./PluginTransferSnapshotLeakFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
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

function _createTallPanelTheme(panelDuration: number): VideoThemeSource {
  return fixtures.patchTheme({
    font: "figtreeStudio",
    lineHeight: 2.05,
    patch: {
      other: {
        video: {
          atomic: {
            duration: { selectedPanel: panelDuration },
            letterSpacing: { wide: 0.4 },
          },
          semantic: {
            motion: { panel: "$atomic.duration.selectedPanel" },
            text: {
              graphic: {
                data: {
                  family: "$atomic.fontFamily.selected",
                  size: "$fontSizes.3xs",
                  weight: "$atomic.fontWeight.regular",
                  lineHeight: "$lineHeights.selected",
                  letterSpacing: "$atomic.letterSpacing.wide",
                  color: "$color.text",
                },
              },
            },
          },
        },
      },
    },
  });
}

function _createTempoStaggerTheme(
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

function _patchOvershootTravel(): VideoThemeSource {
  return fixtures.patchTheme({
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
}

test("portable work transfer rejects uncertified travel easing while admitting valid tempo and staggerScale", () => {
  const input = _createClearedInput();
  const travelOvershoot = _patchOvershootTravel();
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
    const source = _createTempoStaggerTheme(tempo, staggerScale);
    const report = fixtures.report(preset, input, source);
    assert.equal(report.ok, true, JSON.stringify(report.issues));
    [24, 100, 150].forEach((frame) => {
      assert.doesNotThrow(() => {
        return fixtures.render(preset, input, source, frame);
      });
    });
  });
});

test("portable work transfer attributes rough box and rough shape while preserving Classic admission", () => {
  const input = _createClearedInput();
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
  const roughShape = fixtures.patchTheme({
    patch: {
      other: {
        video: { semantic: { sketch: { shape: "$sketch.profile.rough" } } },
      },
    },
  });
  const roughShapeReport = fixtures.report(preset, input, roughShape);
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

test("portable work transfer omits unmounted cover slots when zero-duration panel never closes", () => {
  const input: Input = {
    ...stockContracts[preset].defaultInput,
    artifacts: [{ id: "a", label: "WWWWWWW WWWWWWW WWWWWWW", kind: "note" }],
    transferState: "accepted",
    showIdentityTabs: false,
  };
  const zeroPanelSource = _createTallPanelTheme(0);
  const resolved = makeResolvedVideoThemeFromSource(zeroPanelSource);
  assert.equal(
    getTransferTimelineFromTheme(input, resolved).every((pose) => {
      return pose.opening === 1 && !pose.isCoverClosed;
    }),
    true,
  );
  assert.equal(
    fixtures.slots(preset, input, zeroPanelSource).some((slot) => {
      return slot.slotId.includes(".cover.");
    }),
    false,
  );
  const passReport = fixtures.report(preset, input, zeroPanelSource);
  assert.equal(passReport.ok, true, JSON.stringify(passReport.issues));
  [0, 100, 150].forEach((frame) => {
    assert.doesNotThrow(() => {
      return fixtures.render(preset, input, zeroPanelSource, frame);
    });
  });

  const closingReport = fixtures.report(
    preset,
    input,
    _createTallPanelTheme(10),
  );
  assert.equal(closingReport.ok, false);
  assert.ok(
    closingReport.issues.some((issue) => {
      return (
        issue.slotId === "artifacts.0.cover.label" &&
        issue.reason === "height-overflow"
      );
    }),
    JSON.stringify(closingReport.issues),
  );
});
