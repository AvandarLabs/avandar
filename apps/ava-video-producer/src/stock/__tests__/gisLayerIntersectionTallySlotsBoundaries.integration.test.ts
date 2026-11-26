import assert from "node:assert/strict";
import test from "node:test";
import { minimumInput } from "../presets/GisLayerIntersectionTally/GisLayerIntersectionTally.fixtures";
import { SupportAllocationAlignmentGisFixtures } from "./SupportAllocationAlignmentGisFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";

const PRESET = "gis-layer-intersection-tally" as const;

const LONG_SELECTED_COPY = "WWWWWWWWWWWW WWWWWWWWWWWW WWWWWWWWWWWW";

function _patchRoughSketch(kind: "box" | "shape"): VideoThemeSource {
  return SupportAllocationAlignmentGisFixtures.patchTheme({
    patch: {
      other: {
        video: {
          semantic: { sketch: { [kind]: "$sketch.profile.rough" } },
        },
      },
    },
  });
}

test("gis-layer-intersection-tally face boundary admits JetBrains Mono and rejects wider faces", () => {
  const boundaryInput = {
    ...minimumInput,
    copy: { ...minimumInput.copy, selected: LONG_SELECTED_COPY },
  };
  const monoReport = SupportAllocationAlignmentGisFixtures.report(
    PRESET,
    boundaryInput,
    SupportAllocationAlignmentGisFixtures.theme("jetbrainsMono", 3.0),
  );
  assert.equal(monoReport.ok, true, JSON.stringify(monoReport.issues));
  (["figtreeStudio", "inter"] as const).forEach((face) => {
    const report = SupportAllocationAlignmentGisFixtures.report(
      PRESET,
      boundaryInput,
      SupportAllocationAlignmentGisFixtures.theme(face, 3.0),
    );
    assert.equal(report.ok, false);
    assert.ok(
      report.issues.some((issue) => {
        return (
          issue.slotId === "copy.selected" && issue.reason === "height-overflow"
        );
      }),
      JSON.stringify(report.issues),
    );
  });
});

test("obstacle-free text-to-text clearance rejects copy.selected overlapping tally.ratio", () => {
  const tallTheme = SupportAllocationAlignmentGisFixtures.theme(
    "figtreeStudio",
    3.0,
  );
  const controlReport = SupportAllocationAlignmentGisFixtures.report(
    PRESET,
    minimumInput,
    tallTheme,
  );
  assert.equal(controlReport.ok, true, JSON.stringify(controlReport.issues));
  const collidingInput = {
    ...minimumInput,
    copy: { ...minimumInput.copy, selected: LONG_SELECTED_COPY },
  };
  const collidingReport = SupportAllocationAlignmentGisFixtures.report(
    PRESET,
    collidingInput,
    tallTheme,
  );
  assert.equal(collidingReport.ok, false);
  assert.ok(
    collidingReport.issues.some((issue) => {
      return (
        issue.slotId === "copy.selected" && issue.reason === "height-overflow"
      );
    }),
    JSON.stringify(collidingReport.issues),
  );
});

test("rough shape sketch rejects GIS shape-bounded slots while rough box stays admitted", () => {
  const shapeReport = SupportAllocationAlignmentGisFixtures.report(
    PRESET,
    minimumInput,
    _patchRoughSketch("shape"),
  );
  assert.equal(shapeReport.ok, false);
  ["households.0.badge", "layers.0.label", "copy.selected"].forEach(
    (slotId) => {
      assert.ok(
        shapeReport.issues.some((issue) => {
          return (
            issue.slotId === slotId &&
            issue.reason === "unsupported-geometry" &&
            issue.field === "sketch.shape"
          );
        }),
        JSON.stringify(shapeReport.issues),
      );
    },
  );
  const boxReport = SupportAllocationAlignmentGisFixtures.report(
    PRESET,
    minimumInput,
    _patchRoughSketch("box"),
  );
  assert.equal(boxReport.ok, true, JSON.stringify(boxReport.issues));
});
