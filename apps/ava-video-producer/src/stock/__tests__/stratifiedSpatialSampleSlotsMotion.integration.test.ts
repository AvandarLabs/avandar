/** Stratified Spatial Sample motion easing, text-effect, and rough checks. */

import assert from "node:assert/strict";
import test from "node:test";
import { propEq } from "@avandar/utils";
import { stockContracts } from "../registry/stockContracts";
import { SpecimenStormwaterStratifiedShadeFixtures as fixtures } from "./SpecimenStormwaterStratifiedShadeFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type { TextFitReport } from "../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../presets/StratifiedSpatialSample/StratifiedSpatialSample.schema";

const preset = "stratified-spatial-sample";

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
  kind: "entrance" | "travel",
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

function _patchQuestionEffect(effect: "shadow" | "glow"): VideoThemeSource {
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
                question: {
                  family: "$atomic.fontFamily.selected",
                  size: "$fontSizes.xl",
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

function _createTopSiteInput(base: Readonly<Input>): Input {
  return {
    ...base,
    strata: base.strata.map((stratum, index) => {
      return index === 0
        ? {
            ...stratum,
            polygon: [
              [1, 1],
              [48, 1],
              [48, 95],
              [1, 95],
            ],
          }
        : stratum;
    }),
    sites: base.sites.map((site, index) => {
      return index === 0 ? { ...site, x: 5, y: 2 } : site;
    }),
  };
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

test("stratified spatial sample guards positive and negative entrance and travel overshoot differentially", () => {
  const base = stockContracts[preset].defaultInput;
  const topSiteInput = _createTopSiteInput(base);
  const curves: ReadonlyArray<readonly [number, number, number, number]> = [
    [0.3, 2, 0.6, 2],
    [0.3, -1, 0.6, -1],
  ];
  curves.forEach((curve) => {
    const entranceReport = fixtures.report(
      preset,
      base,
      _patchOvershoot("entrance", curve),
    );
    assert.ok(
      _hasUnsupportedGeometry(
        entranceReport,
        "counts.selected",
        "motion.entrance.easing",
      ) &&
        !_hasUnsupportedGeometry(
          entranceReport,
          "copy.context",
          "motion.entrance.easing",
        ),
    );
    const travelReport = fixtures.report(
      preset,
      topSiteInput,
      _patchOvershoot("travel", curve),
    );
    assert.ok(
      _hasUnsupportedGeometry(
        travelReport,
        "strata.0.fraction",
        "motion.travel.easing",
      ) &&
        !_hasUnsupportedGeometry(
          travelReport,
          "copy.context",
          "motion.travel.easing",
        ),
    );
  });
});

test("stratified spatial sample attributes question text-effects, admits tempos, and spares blank slots", () => {
  const base = stockContracts[preset].defaultInput;
  (["shadow", "glow"] as const).forEach((effect) => {
    const report = fixtures.report(preset, base, _patchQuestionEffect(effect));
    assert.ok(
      _hasUnsupportedGeometry(
        report,
        "counts.selected",
        "text.graphic.question",
      ) &&
        !_hasUnsupportedGeometry(
          report,
          "copy.context",
          "text.graphic.question",
        ),
    );
  });
  [0.8, 1.5].forEach((tempo) => {
    const source = _patchTempo(tempo);
    assert.equal(fixtures.report(preset, base, source).ok, true);
    [0, 18, 36, 72, 116, 150].forEach((frame) => {
      assert.doesNotThrow(() => {
        return fixtures.render(preset, base, source, frame);
      });
    });
  });
  const blankInput: Input = {
    ...base,
    sites: base.sites.map((site, index) => {
      return index === 0 ? { ...site, label: " " } : site;
    }),
  };
  assert.deepEqual(
    fixtures
      .report(preset, blankInput, _patchRoughShape())
      .issues.filter(propEq("slotId", "sites.0.label")),
    [],
  );
});

test("stratified spatial sample attributes rough-shape differentially while admitting rough-box and Classic extreme", () => {
  const input = stockContracts[preset].defaultInput;
  const roughBox = fixtures.patchTheme({
    patch: {
      other: {
        video: { semantic: { sketch: { box: "$sketch.profile.rough" } } },
      },
    },
  });
  assert.equal(fixtures.report(preset, input, roughBox).ok, true);

  const roughShape = fixtures.patchTheme({
    patch: {
      other: {
        video: { semantic: { sketch: { shape: "$sketch.profile.rough" } } },
      },
    },
  });
  const shapeReport = fixtures.report(preset, input, roughShape);
  assert.equal(shapeReport.ok, false);
  assert.ok(
    _hasUnsupportedGeometry(shapeReport, "sites.0.key", "sketch.shape") &&
      _hasUnsupportedGeometry(
        shapeReport,
        "strata.0.calloutKey",
        "sketch.shape",
      ) &&
      !_hasUnsupportedGeometry(shapeReport, "copy.context", "sketch.shape") &&
      !_hasUnsupportedGeometry(shapeReport, "copy.unit", "sketch.shape"),
    JSON.stringify(shapeReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, input, roughShape, 150);
  });

  const classicExtreme = _createClassicExtremeTheme();
  assert.equal(fixtures.report(preset, input, classicExtreme).ok, true);
  assert.doesNotThrow(() => {
    return fixtures.render(preset, input, classicExtreme, 150);
  });
});
