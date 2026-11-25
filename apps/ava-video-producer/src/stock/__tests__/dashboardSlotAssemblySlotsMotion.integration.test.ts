/** Dashboard Slot Assembly motion easing, tempo, stagger, and rough checks. */
import assert from "node:assert/strict";
import test from "node:test";
import { stockContracts } from "../registry/stockContracts";
import { CustodyDashboardApertureDetourFixtures as fixtures } from "./CustodyDashboardApertureDetourFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type { TextFitReport } from "../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../presets/DashboardSlotAssembly/DashboardSlotAssembly.schema";

const preset = "dashboard-slot-assembly";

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

function _patchOvershoot(kind: "travel" | "reveal" | "exit"): VideoThemeSource {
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
              travel: { easing: "$atomic.easing.overshoot" },
              reveal: { easing: "$atomic.easing.overshoot" },
              exit: { easing: "$atomic.easing.overshoot" },
            },
          },
        },
      },
    },
  });
}

test("dashboard slot assembly guards travel, reveal, and exit easing even when guides and scope are hidden", () => {
  const quietInput: Input = {
    ...stockContracts[preset].defaultInput,
    showGuides: false,
    scopeLabel: "",
  };
  (["travel", "reveal", "exit"] as const).forEach((kind) => {
    const source = _patchOvershoot(kind);
    const report = fixtures.report(preset, quietInput, source);
    assert.equal(report.ok, false);
    assert.ok(
      _hasUnsupportedGeometry(report, "boardTitle", `motion.${kind}.easing`) &&
        _hasUnsupportedGeometry(
          report,
          "widgets.0.title",
          `motion.${kind}.easing`,
        ),
      `${kind}:${JSON.stringify(report.issues)}`,
    );
    assert.throws(() => {
      return fixtures.render(preset, quietInput, source, 52);
    });
  });

  [
    { tempo: 0.8, staggerScale: 0 },
    { tempo: 1.5, staggerScale: 3 },
  ].forEach(({ tempo, staggerScale }) => {
    const source = _patchTempoStagger(tempo, staggerScale);
    const report = fixtures.report(preset, quietInput, source);
    assert.equal(report.ok, true, JSON.stringify(report.issues));
    [18, 52, 150].forEach((frame) => {
      assert.doesNotThrow(() => {
        return fixtures.render(preset, quietInput, source, frame);
      });
    });
  });
});

test("dashboard slot assembly attributes rough box always and rough shape only when guides are enabled", () => {
  const withGuides = stockContracts[preset].defaultInput;
  const withoutGuides: Input = { ...withGuides, showGuides: false };
  const roughBox = fixtures.patchTheme({
    patch: {
      other: {
        video: { semantic: { sketch: { box: "$sketch.profile.rough" } } },
      },
    },
  });
  const roughBoxReport = fixtures.report(preset, withoutGuides, roughBox);
  assert.equal(roughBoxReport.ok, false);
  assert.ok(
    _hasUnsupportedGeometry(roughBoxReport, "boardTitle", "sketch.box") &&
      _hasUnsupportedGeometry(roughBoxReport, "widgets.0.title", "sketch.box"),
    JSON.stringify(roughBoxReport.issues),
  );

  const roughShape = fixtures.patchTheme({
    patch: {
      other: {
        video: { semantic: { sketch: { shape: "$sketch.profile.rough" } } },
      },
    },
  });
  const roughShapeWithGuides = fixtures.report(preset, withGuides, roughShape);
  assert.equal(roughShapeWithGuides.ok, false);
  assert.ok(
    _hasUnsupportedGeometry(roughShapeWithGuides, "boardTitle", "sketch.shape"),
    JSON.stringify(roughShapeWithGuides.issues),
  );
  assert.equal(fixtures.report(preset, withoutGuides, roughShape).ok, true);

  const classicExtreme = _createClassicExtremeTheme();
  assert.equal(fixtures.report(preset, withGuides, classicExtreme).ok, true);
  assert.doesNotThrow(() => {
    return fixtures.render(preset, withGuides, classicExtreme, 80);
  });
});
