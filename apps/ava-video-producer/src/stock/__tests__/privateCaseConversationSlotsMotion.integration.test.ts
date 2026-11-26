/** Private Case Conversation motion easing, tempo, and rough-profile checks. */

import assert from "node:assert/strict";
import test from "node:test";
import { stockContracts } from "../registry/stockContracts";
import { ParcelPopulationConversationWorksFixtures as fixtures } from "./ParcelPopulationConversationWorksFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type { TextFitReport } from "../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../presets/PrivateCaseConversation/PrivateCaseConversation.schema";

const preset = "private-case-conversation";

function _createClearInput(): Input {
  const base = stockContracts[preset].defaultInput;
  return {
    ...base,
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
): VideoThemeSource {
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

test("private case conversation guards travel, entrance, and reveal easing while admitting valid tempo", () => {
  const clearInput = _createClearInput();
  (["travel", "entrance", "reveal"] as const).forEach((kind) => {
    const source = _patchOvershoot(kind);
    const report = fixtures.report(preset, clearInput, source);
    assert.equal(report.ok, false);
    assert.ok(
      _hasUnsupportedGeometry(
        report,
        "roomLabels.meeting",
        `motion.${kind}.easing`,
      ) &&
        _hasUnsupportedGeometry(
          report,
          "roomLabels.waiting",
          `motion.${kind}.easing`,
        ),
      `${kind}:${JSON.stringify(report.issues)}`,
    );
    assert.throws(() => {
      return fixtures.render(preset, clearInput, source, 84);
    });
  });

  [0.8, 1.5].forEach((tempo) => {
    const source = _patchTempo(tempo);
    const report = fixtures.report(preset, clearInput, source);
    assert.equal(report.ok, true, JSON.stringify(report.issues));
    [20, 64, 150].forEach((frame) => {
      assert.doesNotThrow(() => {
        return fixtures.render(preset, clearInput, source, frame);
      });
    });
  });
});

test("private case conversation attributes rough box and rough shape honestly while admitting Classic", () => {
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
  const roughShape = fixtures.report(
    preset,
    clearInput,
    _patchRoughSketch("shape"),
  );
  assert.equal(roughShape.ok, false);
  assert.ok(
    _hasUnsupportedGeometry(roughShape, "roomLabels.waiting", "sketch.shape") &&
      !_hasUnsupportedGeometry(roughShape, "copy.example", "sketch.shape") &&
      !_hasUnsupportedGeometry(roughShape, "requestLabel", "sketch.shape"),
    JSON.stringify(roughShape.issues),
  );
  const classicExtreme = _createClassicExtremeTheme();
  assert.equal(
    fixtures.report(preset, stockContracts[preset].defaultInput, classicExtreme)
      .ok,
    true,
  );
  assert.doesNotThrow(() => {
    return fixtures.render(
      preset,
      stockContracts[preset].defaultInput,
      classicExtreme,
      84,
    );
  });
});
