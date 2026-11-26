/** Shelter Usable Area Capacity motion easing, tempo, and rough checks. */

import assert from "node:assert/strict";
import test from "node:test";
import { stockContracts } from "../registry/stockContracts";
import { SeedSchoolWorkshopShelterFixtures as fixtures } from "./SeedSchoolWorkshopShelterFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type { TextFitReport } from "../contracts/stockTextLayout/stockTextLayout.types";

const preset = "shelter-usable-area-capacity";

function _hasUnsupported(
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

function _patchOvershoot(kind: "entrance" | "reveal"): VideoThemeSource {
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

function _patchRoughSketch(kind: "box" | "shape"): VideoThemeSource {
  return fixtures.patchTheme({
    patch: {
      other: {
        video: { semantic: { sketch: { [kind]: "$sketch.profile.rough" } } },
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
              entrance: { easing: "$atomic.easing.overshoot" },
              reveal: { easing: "$atomic.easing.overshoot" },
            },
          },
        },
      },
    },
  });
}

test("shelter-usable-area-capacity guards entrance and reveal easing and admits scaled tempos", () => {
  const input = stockContracts[preset].defaultInput;
  const entrance = fixtures.report(preset, input, _patchOvershoot("entrance"));
  assert.equal(entrance.ok, false);
  assert.ok(
    _hasUnsupported(entrance, "copy.gross", "motion.entrance.easing") &&
      _hasUnsupported(
        entrance,
        "floorTiles.2.roleNumber",
        "motion.entrance.easing",
      ),
  );
  const reveal = fixtures.report(preset, input, _patchOvershoot("reveal"));
  assert.equal(reveal.ok, false);
  assert.ok(
    _hasUnsupported(reveal, "copy.usable", "motion.reveal.easing") &&
      _hasUnsupported(reveal, "copy.capacity", "motion.reveal.easing"),
  );
  [0.8, 1.5].forEach((tempo) => {
    const source = _patchTempo(tempo);
    assert.equal(fixtures.report(preset, input, source).ok, true);
    [0, 54, 90, 114, 150].forEach((frame) => {
      assert.doesNotThrow(() => {
        return fixtures.render(preset, input, source, frame);
      });
    });
  });
});

test("shelter-usable-area-capacity attributes rough box and rough shape honestly while admitting Classic", () => {
  const input = stockContracts[preset].defaultInput;
  const roughBox = fixtures.report(preset, input, _patchRoughSketch("box"));
  assert.equal(roughBox.ok, false);
  assert.ok(
    _hasUnsupported(roughBox, "copy.gross", "sketch.box") &&
      _hasUnsupported(roughBox, "copy.usable", "sketch.box") &&
      _hasUnsupported(roughBox, "floorTiles.2.roleNumber", "sketch.box") &&
      !_hasUnsupported(roughBox, "copy.context", "sketch.box") &&
      !_hasUnsupported(roughBox, "copy.sleeping", "sketch.box"),
  );
  const roughShape = fixtures.report(preset, input, _patchRoughSketch("shape"));
  assert.equal(roughShape.ok, false);
  assert.ok(
    _hasUnsupported(roughShape, "copy.gross", "sketch.shape") &&
      _hasUnsupported(roughShape, "copy.usable", "sketch.shape") &&
      !_hasUnsupported(roughShape, "copy.context", "sketch.shape") &&
      !_hasUnsupported(roughShape, "copy.capacity", "sketch.shape"),
  );
  const classicExtreme = _createClassicExtremeTheme();
  assert.equal(fixtures.report(preset, input, classicExtreme).ok, true);
  assert.doesNotThrow(() => {
    return fixtures.render(preset, input, classicExtreme, 90);
  });
});
