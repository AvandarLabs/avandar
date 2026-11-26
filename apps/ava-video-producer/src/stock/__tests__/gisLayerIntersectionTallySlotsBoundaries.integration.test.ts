/** GIS Layer Intersection Tally face, clearance, and rough-sketch bounds. */

import assert from "node:assert/strict";
import test from "node:test";
import {
  denseInput,
  minimumInput,
} from "../presets/GisLayerIntersectionTally/GisLayerIntersectionTally.fixtures";
import { SupportAllocationAlignmentGisFixtures as fixtures } from "./SupportAllocationAlignmentGisFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";

const PRESET = "gis-layer-intersection-tally" as const;

const LONG_SELECTED_COPY = "WWWWWWWWWWWW WWWWWWWWWWWW WWWWWWWWWWWW";

function _patchRoughSketch(kind: "box" | "shape"): VideoThemeSource {
  return fixtures.patchTheme({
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
  const monoReport = fixtures.report(
    PRESET,
    boundaryInput,
    fixtures.theme("jetbrainsMono", 3.0),
  );
  assert.equal(monoReport.ok, true, JSON.stringify(monoReport.issues));
  (["figtreeStudio", "inter"] as const).forEach((face) => {
    const report = fixtures.report(
      PRESET,
      boundaryInput,
      fixtures.theme(face, 3.0),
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

function _hasHeightOverflow(
  report: ReturnType<typeof fixtures.report>,
  slotId: string,
): boolean {
  return report.issues.some((issue) => {
    return issue.slotId === slotId && issue.reason === "height-overflow";
  });
}

test("obstacle-free text-to-text clearance rejects copy.total overlapping copy.members", () => {
  const tall = fixtures.theme("figtreeStudio", 3);
  const control = {
    ...minimumInput,
    copy: { ...minimumInput.copy, total: LONG_SELECTED_COPY, members: "" },
  };
  const colliding = {
    ...minimumInput,
    copy: {
      ...minimumInput.copy,
      total: LONG_SELECTED_COPY,
      members: "Members",
    },
  };
  const passReport = fixtures.report(PRESET, control, tall);
  assert.equal(passReport.ok, true, JSON.stringify(passReport.issues));
  assert.doesNotThrow(() => {
    return fixtures.render(PRESET, control, tall, 150);
  });
  const failReport = fixtures.report(PRESET, colliding, tall);
  assert.equal(failReport.ok, false);
  assert.ok(
    _hasHeightOverflow(failReport, "copy.total") &&
      _hasHeightOverflow(failReport, "copy.members"),
    JSON.stringify(failReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(PRESET, colliding, tall, 150);
  }, /copy\.(total|members)/);
});

test("rough shape sketch rejects GIS shape-bounded slots while rough box stays admitted", () => {
  const shapeReport = fixtures.report(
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
  const boxReport = fixtures.report(
    PRESET,
    minimumInput,
    _patchRoughSketch("box"),
  );
  assert.equal(boxReport.ok, true, JSON.stringify(boxReport.issues));
});

test("gis-layer-intersection-tally clamps collapsed post-clearance bounds without invalid-input issues", () => {
  const report = fixtures.report(PRESET, denseInput, fixtures.extremeTheme());
  assert.equal(report.ok, false);
  assert.equal(
    report.issues.filter((issue) => {
      return issue.reason === "invalid-input";
    }).length,
    0,
    JSON.stringify(report.issues),
  );
});
