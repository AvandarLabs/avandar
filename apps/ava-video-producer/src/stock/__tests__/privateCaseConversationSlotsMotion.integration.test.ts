/** Private Case Conversation motion easing, tempo, and rough-profile checks. */

import assert from "node:assert/strict";
import test from "node:test";
import { stockContracts } from "../registry/stockContracts";
import { ParcelPopulationConversationWorksFixtures as fixtures } from "./ParcelPopulationConversationWorksFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type { TextFitReport } from "../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../presets/PrivateCaseConversation/PrivateCaseConversation.schema";

const preset = "private-case-conversation";
const OVERSHOOT_CURVES: ReadonlyArray<
  readonly [number, number, number, number]
> = [
  [0.3, 2, 0.6, 2],
  [0.3, -1, 0.6, -1],
];

function _createClearInput(overrides: Partial<Input> = {}): Input {
  const base = stockContracts[preset].defaultInput;
  return {
    ...base,
    ...overrides,
    people: base.people.map((person) => {
      return person.role === "supporter" ? { ...person, label: "" } : person;
    }),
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

function _patchOvershoot(
  kind: "travel" | "entrance" | "reveal",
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
              travel: { easing: "$atomic.easing.overshoot" },
              entrance: { easing: "$atomic.easing.overshoot" },
              reveal: { easing: "$atomic.easing.overshoot" },
            },
          },
        },
      },
    },
  });
}

test("private case conversation guards positive and negative overshoot differentially by motion source", () => {
  const screenHidden = _createClearInput({
    partition: "screen",
    showWaitingSupporter: false,
  });
  (["travel", "entrance", "reveal"] as const).forEach((kind) => {
    OVERSHOOT_CURVES.forEach((curve) => {
      const source = _patchOvershoot(kind, curve);
      const report = fixtures.report(preset, screenHidden, source);
      assert.equal(report.ok, false);
      assert.ok(
        _hasUnsupportedGeometry(
          report,
          "roomLabels.waiting",
          `motion.${kind}.easing`,
        ) &&
          !_hasUnsupportedGeometry(
            report,
            "copy.example",
            `motion.${kind}.easing`,
          ) &&
          !_hasUnsupportedGeometry(
            report,
            "roomLabels.meeting",
            `motion.${kind}.easing`,
          ),
        `${kind}/${curve}:${JSON.stringify(report.issues)}`,
      );
      assert.throws(() => {
        return fixtures.render(preset, screenHidden, source, 84);
      });
    });
  });
});

test("private case conversation admits valid tempo, skips blank supporter diagnostics, and spares reveal when inset stays visible", () => {
  const clearVisible = _createClearInput({ showWaitingSupporter: true });
  [0.8, 1.5].forEach((tempo) => {
    const source = _patchTempo(tempo);
    const report = fixtures.report(preset, clearVisible, source);
    assert.equal(report.ok, true, JSON.stringify(report.issues));
    [20, 64, 150].forEach((frame) => {
      assert.doesNotThrow(() => {
        return fixtures.render(preset, clearVisible, source, frame);
      });
    });
  });
  const revealOvershoot = fixtures.report(
    preset,
    clearVisible,
    _patchOvershoot("reveal", [0.3, 2, 0.6, 2]),
  );
  assert.equal(
    revealOvershoot.ok,
    true,
    JSON.stringify(revealOvershoot.issues),
  );
  const roughBox = fixtures.report(
    preset,
    clearVisible,
    _patchRoughSketch("box"),
  );
  assert.equal(
    roughBox.issues.some((issue) => {
      return issue.slotId === "people.2.label";
    }),
    false,
  );
});

test("private case conversation attributes rough box and rough shape differentially", () => {
  const clearInput = _createClearInput();
  const roughBox = fixtures.report(
    preset,
    clearInput,
    _patchRoughSketch("box"),
  );
  assert.equal(roughBox.ok, false);
  assert.ok(
    _hasUnsupportedGeometry(roughBox, "roomLabels.meeting", "sketch.box") &&
      _hasUnsupportedGeometry(roughBox, "roomLabels.waiting", "sketch.box") &&
      !_hasUnsupportedGeometry(roughBox, "copy.example", "sketch.box"),
    JSON.stringify(roughBox.issues),
  );
  const doorInput = _createClearInput({ partition: "door" });
  const roughShape = fixtures.report(
    preset,
    doorInput,
    _patchRoughSketch("shape"),
  );
  assert.equal(roughShape.ok, false);
  assert.ok(
    _hasUnsupportedGeometry(roughShape, "roomLabels.waiting", "sketch.shape") &&
      !_hasUnsupportedGeometry(roughShape, "copy.example", "sketch.shape") &&
      !_hasUnsupportedGeometry(roughShape, "requestLabel", "sketch.shape"),
    JSON.stringify(roughShape.issues),
  );
  assert.equal(
    fixtures.report(preset, clearInput, _patchRoughSketch("shape")).ok,
    true,
  );
});

test("private case conversation admits extreme theme combinations on Classic", () => {
  const classicExtreme = _createClassicExtremeTheme();
  const defaultInput = stockContracts[preset].defaultInput;
  assert.equal(fixtures.report(preset, defaultInput, classicExtreme).ok, true);
  assert.doesNotThrow(() => {
    return fixtures.render(preset, defaultInput, classicExtreme, 84);
  });
});
