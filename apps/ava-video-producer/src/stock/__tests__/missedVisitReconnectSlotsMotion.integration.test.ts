/** Missed Visit Reconnect motion, tempo, rough-box, and rough-shape checks. */

import assert from "node:assert/strict";
import test from "node:test";
import { propEq } from "@avandar/utils";
import { stockContracts } from "../registry/stockContracts";
import { SuppressionReconnectClinicRevisitsFixtures as fixtures } from "./SuppressionReconnectClinicRevisitsFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type { TextFitReport } from "../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../presets/MissedVisitReconnect/MissedVisitReconnect.schema";

const preset = "missed-visit-reconnect";
const OVERSHOOTS = [
  ["positive", [0.3, 2, 0.6, 2]],
  ["negative", [0.3, -1, 0.6, -1]],
] as const;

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
  kind: "travel" | "entrance",
  bezier: readonly [number, number, number, number],
): VideoThemeSource {
  return fixtures.patchTheme({
    patch: {
      other: {
        video: {
          atomic: { easing: { overshoot: [...bezier] } },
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

function _patchSketch(kind: "box" | "shape"): VideoThemeSource {
  return fixtures.patchTheme({
    patch: {
      other: {
        video: { semantic: { sketch: { [kind]: "$sketch.profile.rough" } } },
      },
    },
  });
}

function _createClassicExtreme(): VideoThemeSource {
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
              entrance: { easing: "$atomic.easing.overshoot" },
            },
          },
        },
      },
    },
  });
}

function _assertOvershoot(
  direction: string,
  bezier: readonly [number, number, number, number],
): void {
  const defaultInput = stockContracts[preset].defaultInput;
  const travel = fixtures.report(
    preset,
    defaultInput,
    _patchOvershoot("travel", bezier),
  );
  assert.ok(
    _hasUnsupportedGeometry(travel, "cases.0.label", "motion.travel.easing") &&
      !_hasUnsupportedGeometry(
        travel,
        "cases.1.label",
        "motion.travel.easing",
      ) &&
      !_hasUnsupportedGeometry(travel, "sceneLabel", "motion.travel.easing"),
    `travel/${direction}:${JSON.stringify(travel.issues)}`,
  );
  const entrance = fixtures.report(
    preset,
    defaultInput,
    _patchOvershoot("entrance", bezier),
  );
  assert.ok(
    _hasUnsupportedGeometry(
      entrance,
      "cases.1.label",
      "motion.entrance.easing",
    ) &&
      !_hasUnsupportedGeometry(
        entrance,
        "cases.0.label",
        "motion.entrance.easing",
      ),
    `entrance/${direction}:${JSON.stringify(entrance.issues)}`,
  );
}

test("missed visit reconnect guards positive and negative travel and entrance overshoot on moving rows", () => {
  OVERSHOOTS.forEach(([direction, bezier]) => {
    _assertOvershoot(direction, bezier);
  });
});

test("missed visit reconnect admits slower and faster tempos across moving rows", () => {
  const defaultInput = stockContracts[preset].defaultInput;
  [0.8, 1.5].forEach((tempo) => {
    const source = _patchTempo(tempo);
    assert.equal(fixtures.report(preset, defaultInput, source).ok, true);
    assert.doesNotThrow(() => {
      return fixtures.render(preset, defaultInput, source, 96);
    });
  });
});

test("missed visit reconnect attributes rough shape differentially and admits rough box and Classic", () => {
  const defaultInput = stockContracts[preset].defaultInput;
  const shapeReport = fixtures.report(
    preset,
    defaultInput,
    _patchSketch("shape"),
  );
  assert.equal(shapeReport.ok, false);
  assert.ok(
    _hasUnsupportedGeometry(
      shapeReport,
      "places.calendarLabel",
      "sketch.shape",
    ) &&
      _hasUnsupportedGeometry(
        shapeReport,
        "places.clinicLabel",
        "sketch.shape",
      ) &&
      _hasUnsupportedGeometry(
        shapeReport,
        "outcomes.unreached.count",
        "sketch.shape",
      ) &&
      !_hasUnsupportedGeometry(shapeReport, "sceneLabel", "sketch.shape") &&
      !_hasUnsupportedGeometry(
        shapeReport,
        "places.homeLabel",
        "sketch.shape",
      ) &&
      !_hasUnsupportedGeometry(shapeReport, "copy.group", "sketch.shape"),
    JSON.stringify(shapeReport.issues),
  );
  assert.equal(
    fixtures.report(preset, defaultInput, _patchSketch("box")).ok,
    true,
  );
  const classicExtreme = _createClassicExtreme();
  assert.equal(fixtures.report(preset, defaultInput, classicExtreme).ok, true);
  assert.doesNotThrow(() => {
    return fixtures.render(preset, defaultInput, classicExtreme, 96);
  });
});

test("missed visit reconnect attributes doorstep rough shape on sceneLabel when places are blank", () => {
  const base = stockContracts[preset].defaultInput;
  const oneDoorstep: Input = {
    ...base,
    sceneLabel: "W".repeat(24),
    places: { homeLabel: " ", calendarLabel: " ", clinicLabel: " " },
    cases: [
      {
        ...base.cases[0],
        label: "",
        channel: "doorstep",
        outcome: "unreached",
      },
    ],
  };
  const sceneSlot = fixtures
    .slots(preset, oneDoorstep, fixtures.theme())
    .find(propEq("slotId", "sceneLabel"));
  assert.ok(sceneSlot?.availableBounds);
  assert.ok(sceneSlot.availableBounds.height <= 146.5 + 1e-6);
  const shapeReport = fixtures.report(
    preset,
    oneDoorstep,
    _patchSketch("shape"),
  );
  assert.equal(
    _hasUnsupportedGeometry(shapeReport, "sceneLabel", "sketch.shape"),
    true,
    JSON.stringify(shapeReport.issues),
  );
});

test("missed visit reconnect skips travel and entrance overshoot diagnostics on blank case labels", () => {
  const base = stockContracts[preset].defaultInput;
  const blankRows: Input = {
    ...base,
    cases: base.cases.map((item, index) => {
      return index < 2 ? { ...item, label: "" } : item;
    }),
  };
  const travelReport = fixtures.report(
    preset,
    blankRows,
    _patchOvershoot("travel", [0.3, 2, 0.6, 2]),
  );
  const entranceReport = fixtures.report(
    preset,
    blankRows,
    _patchOvershoot("entrance", [0.3, 2, 0.6, 2]),
  );
  assert.equal(
    _hasUnsupportedGeometry(
      travelReport,
      "cases.0.label",
      "motion.travel.easing",
    ),
    false,
  );
  assert.equal(
    _hasUnsupportedGeometry(
      entranceReport,
      "cases.1.label",
      "motion.entrance.easing",
    ),
    false,
  );
});
