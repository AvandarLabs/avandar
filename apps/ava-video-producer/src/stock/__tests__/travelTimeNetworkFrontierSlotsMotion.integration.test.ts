/** Travel Time Network Frontier motion, text-effect, and sketch checks. */

import assert from "node:assert/strict";
import test from "node:test";
import { propEq } from "@avandar/utils";
import { stockContracts } from "../registry/stockContracts";
import { SurveillanceTravelVaccinationReunionFixtures as fixtures } from "./SurveillanceTravelVaccinationReunionFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type { TextFitReport } from "../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../presets/TravelTimeNetworkFrontier/TravelTimeNetworkFrontier.schema";

const preset = "travel-time-network-frontier";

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
  kind: "reveal" | "travel",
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

function _patchRoleEffect(
  role: "data" | "value",
  effect: "shadow" | "glow",
): VideoThemeSource {
  const size = role === "data" ? "$fontSizes.3xs" : "$fontSizes.xs";
  return fixtures.patchTheme({
    patch: {
      other: {
        video: {
          atomic:
            effect === "shadow"
              ? {
                  textShadow: {
                    selected: { offsetX: 1, offsetY: 2, blur: 4, alpha: 0.5 },
                  },
                }
              : { glow: { selected: { blur: 6, spread: 2, opacity: 0.6 } } },
          semantic: {
            text: {
              graphic: {
                [role]: {
                  family: "$atomic.fontFamily.selected",
                  size,
                  weight: "$atomic.fontWeight.regular",
                  lineHeight: "$lineHeights.selected",
                  color: "$color.text",
                  ...(effect === "shadow"
                    ? { textShadow: "$atomic.textShadow.selected" }
                    : { glow: "$atomic.glow.selected" }),
                },
              },
            },
          },
        },
      },
    },
  });
}

function _patchRoughShape(): VideoThemeSource {
  return fixtures.patchTheme({
    patch: {
      other: {
        video: { semantic: { sketch: { shape: "$sketch.profile.rough" } } },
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
            sketch: { shape: "$sketch.profile.rough" },
            stroke: { scale: "$atomic.multiplier.triple" },
            motion: {
              easingProfile: "authored",
              tempo: "$atomic.tempo.slow",
              entrance: { easing: "$atomic.easing.overshoot" },
              reveal: { easing: "$atomic.easing.overshoot" },
              travel: { easing: "$atomic.easing.overshoot" },
            },
          },
        },
      },
    },
  });
}

test("travel frontier guards positive and negative reveal and travel overshoot differentially", () => {
  const base = stockContracts[preset].defaultInput;
  const roadNearRailInput: Input = {
    ...base,
    nodes: [
      { id: "o", label: "Origin", x: 10, y: 95 },
      { id: "a", label: "Stop A", x: 55, y: 95 },
      { id: "b", label: "Stop B", x: 75, y: 35 },
      { id: "c", label: "Stop C", x: 35, y: 50 },
    ],
  };
  const curves: ReadonlyArray<readonly [number, number, number, number]> = [
    [0.3, 2, 0.6, 2],
    [0.3, -1, 0.6, -1],
  ];
  (["reveal", "travel"] as const).forEach((kind) => {
    curves.forEach((curve) => {
      const report = fixtures.report(
        preset,
        roadNearRailInput,
        _patchOvershoot(kind, curve),
      );
      assert.ok(
        _hasUnsupportedGeometry(
          report,
          "roads.0.minutes",
          `motion.${kind}.easing`,
        ) &&
          !_hasUnsupportedGeometry(
            report,
            "modeLabel",
            `motion.${kind}.easing`,
          ),
      );
    });
  });
});

function _assertRoleEffects(base: Input, effect: "shadow" | "glow"): void {
  const dataReport = fixtures.report(
    preset,
    base,
    _patchRoleEffect("data", effect),
  );
  assert.ok(
    _hasUnsupportedGeometry(
      dataReport,
      "nodes.0.marker",
      "text.graphic.data",
    ) &&
      _hasUnsupportedGeometry(
        dataReport,
        "roads.0.minutes",
        "text.graphic.data",
      ) &&
      !_hasUnsupportedGeometry(dataReport, "modeLabel", "text.graphic.data"),
  );
  const valueReport = fixtures.report(
    preset,
    base,
    _patchRoleEffect("value", effect),
  );
  assert.ok(
    _hasUnsupportedGeometry(
      valueReport,
      "nodes.0.index",
      "text.graphic.value",
    ) &&
      !_hasUnsupportedGeometry(
        valueReport,
        "nodes.0.cost",
        "text.graphic.value",
      ),
  );
}

test("travel frontier attributes data and value text-effects, admits tempos, and spares blank slots", () => {
  const base = stockContracts[preset].defaultInput;
  (["shadow", "glow"] as const).forEach((effect) => {
    _assertRoleEffects(base, effect);
  });
  [0.8, 1.5].forEach((tempo) => {
    const source = _patchTempo(tempo);
    assert.equal(fixtures.report(preset, base, source).ok, true);
    assert.doesNotThrow(() => {
      return fixtures.render(preset, base, source, 70);
    });
  });
  const blankInput: Input = {
    ...base,
    nodes: base.nodes.map((node, index) => {
      return index === 0 ? { ...node, label: " " } : node;
    }),
  };
  assert.deepEqual(
    fixtures
      .report(preset, blankInput, _patchRoughShape())
      .issues.filter(propEq("slotId", "nodes.0.label")),
    [],
  );
});

test("travel frontier attributes rough shape differentially while admitting Classic extreme", () => {
  const input = stockContracts[preset].defaultInput;
  const roughReport = fixtures.report(preset, input, _patchRoughShape());
  assert.equal(roughReport.ok, false);
  assert.ok(
    _hasUnsupportedGeometry(roughReport, "nodes.0.marker", "sketch.shape") &&
      !_hasUnsupportedGeometry(roughReport, "nodes.0.label", "sketch.shape"),
  );
  const classicExtreme = _createClassicExtremeTheme();
  assert.equal(fixtures.report(preset, input, classicExtreme).ok, true);
  assert.doesNotThrow(() => {
    return fixtures.render(preset, input, classicExtreme, 70);
  });
});
