/** Shelter Usable Area Capacity motion easing, tempo, and rough checks. */

import assert from "node:assert/strict";
import test from "node:test";
import { propEq } from "@avandar/utils";
import { stockContracts } from "../registry/stockContracts";
import { SeedSchoolWorkshopShelterFixtures as fixtures } from "./SeedSchoolWorkshopShelterFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type { TextFitReport } from "../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../presets/ShelterUsableAreaCapacity/ShelterUsableAreaCapacity.schema";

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

function _patchOvershoot(
  kind: "entrance" | "reveal",
  curve: readonly [number, number, number, number],
): VideoThemeSource {
  return fixtures.patchTheme({
    patch: {
      other: {
        video: {
          atomic: { easing: { overshoot: [...curve] } },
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

function _createExcludedFootprintInput(usable: string): Input {
  const base = stockContracts[preset].defaultInput;
  return {
    ...base,
    floorTiles: [
      { id: "s0", column: 0, row: 0, role: "sleeping" },
      { id: "s1", column: 1, row: 0, role: "sleeping" },
      { id: "c2", column: 0, row: 2, role: "circulation" },
      { id: "s3", column: 0, row: 1, role: "sleeping" },
    ],
    copy: { ...base.copy, usable },
  };
}

function _patchWideNegativeEntrance(): VideoThemeSource {
  return fixtures.patchTheme({
    patch: {
      other: {
        video: {
          atomic: {
            easing: { overshoot: [0.3, -1, 0.6, -1] },
            strokeWidth: { wide: 12 },
          },
          semantic: {
            stroke: { default: "$atomic.strokeWidth.wide" },
            motion: {
              easingProfile: "authored",
              entrance: { easing: "$atomic.easing.overshoot" },
            },
          },
        },
      },
    },
  });
}

test("shelter-usable-area-capacity gates revealed text on reveal > 0 and tags shifted entrance obstacles", () => {
  const base = stockContracts[preset].defaultInput;
  const source = _patchWideNegativeEntrance();
  const nonBlankSlots = fixtures.slots(
    preset,
    _createExcludedFootprintInput(base.copy.usable),
    source,
  );
  const blankSlots = fixtures.slots(
    preset,
    _createExcludedFootprintInput(" "),
    source,
  );
  const nonBlankTile = nonBlankSlots.find(
    propEq("slotId", "floorTiles.2.roleNumber"),
  );
  const blankTile = blankSlots.find(
    propEq("slotId", "floorTiles.2.roleNumber"),
  );
  assert.ok(nonBlankTile?.availableBounds && blankTile?.availableBounds);
  assert.equal(
    nonBlankTile.availableBounds.height,
    blankTile.availableBounds.height,
  );
  const report = fixtures.report(
    preset,
    _createExcludedFootprintInput(base.copy.usable),
    source,
  );
  assert.ok(
    _hasUnsupported(
      report,
      "floorTiles.2.roleNumber",
      "motion.entrance.easing",
    ),
  );
});

test("shelter-usable-area-capacity guards positive and negative entrance and reveal overshoot differentially", () => {
  const base = stockContracts[preset].defaultInput;
  const wideGross: Input = {
    ...base,
    copy: { ...base.copy, gross: "W".repeat(32) },
  };
  const curves: ReadonlyArray<readonly [number, number, number, number]> = [
    [0.3, 2, 0.6, 2],
    [0.3, -1, 0.6, -1],
  ];
  curves.forEach((curve) => {
    const entrance = fixtures.report(
      preset,
      wideGross,
      _patchOvershoot("entrance", curve),
    );
    assert.equal(entrance.ok, false);
    assert.ok(
      _hasUnsupported(entrance, "copy.gross", "motion.entrance.easing") &&
        !_hasUnsupported(entrance, "copy.sleeping", "motion.entrance.easing") &&
        !_hasUnsupported(entrance, "copy.capacity", "motion.entrance.easing"),
    );
    const reveal = fixtures.report(
      preset,
      base,
      _patchOvershoot("reveal", curve),
    );
    assert.equal(reveal.ok, false);
    assert.ok(
      _hasUnsupported(reveal, "copy.usable", "motion.reveal.easing") &&
        _hasUnsupported(reveal, "copy.benchmark", "motion.reveal.easing") &&
        !_hasUnsupported(reveal, "copy.capacity", "motion.reveal.easing"),
    );
  });
  [0.8, 1.5].forEach((tempo) => {
    const source = _patchTempo(tempo);
    assert.equal(fixtures.report(preset, base, source).ok, true);
    [0, 54, 90, 114, 150].forEach((frame) => {
      assert.doesNotThrow(() => {
        return fixtures.render(preset, base, source, frame);
      });
    });
  });
});

test("shelter-usable-area-capacity spares whitespace slots under rough sketch and overshoot", () => {
  const base = stockContracts[preset].defaultInput;
  const blankInput: Input = {
    ...base,
    copy: { ...base.copy, gross: "   ", usable: "   ", benchmark: "   " },
  };
  const source = fixtures.patchTheme({
    patch: {
      other: {
        video: {
          atomic: { easing: { overshoot: [0.3, 2, 0.6, 2] } },
          semantic: {
            sketch: {
              box: "$sketch.profile.rough",
              shape: "$sketch.profile.rough",
            },
            motion: {
              easingProfile: "authored",
              entrance: { easing: "$atomic.easing.overshoot" },
              reveal: { easing: "$atomic.easing.overshoot" },
            },
          },
        },
      },
    },
  });
  const blankIds = new Set(["copy.gross", "copy.usable", "copy.benchmark"]);
  const report = fixtures.report(preset, blankInput, source);
  assert.deepEqual(
    report.issues.filter((issue) => {
      return blankIds.has(issue.slotId);
    }),
    [],
  );
});

test("shelter-usable-area-capacity attributes rough box and rough shape differentially while admitting Classic", () => {
  const input = stockContracts[preset].defaultInput;
  const roughBox = fixtures.report(preset, input, _patchRoughSketch("box"));
  assert.equal(roughBox.ok, false);
  assert.ok(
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
