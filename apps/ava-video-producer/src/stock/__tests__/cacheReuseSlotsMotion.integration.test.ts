/** Motion easing and rough-sketch checks for Cache Reuse. */
import assert from "node:assert/strict";
import test from "node:test";
import { getScopedVideoThemeSource } from "../../videoTheme/VideoThemeScope/getScopedVideoThemeSource/getScopedVideoThemeSource";
import { stockContracts } from "../registry/stockContracts";
import { getChartSource } from "./chartSlots.fixtures";
import { OutboxCacheDriftFixtures as fixtures } from "./OutboxCacheDriftFixtures";
import type { TextFitReport } from "../contracts/stockTextLayout/stockTextLayout.types";

const preset = "cache-reuse";

function _patchSemantic(
  semantic: Record<string, unknown>,
  font = "figtreeStudio",
) {
  return getScopedVideoThemeSource({
    outer: getChartSource(font, 1.5),
    inner: { patches: [{ other: { video: { semantic } } }] },
  });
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

test("cache reuse rejects travel and reveal overshoot and undershoot on authored and profile curves", () => {
  const input = stockContracts[preset].defaultInput;
  const travelUndershoot = _patchSemantic({
    motion: {
      easingProfile: "authored",
      travel: { easing: [0, -1, 1, -1] },
    },
  });
  const travelReport = fixtures.report(preset, input, travelUndershoot);
  assert.equal(travelReport.ok, false);
  assert.ok(
    _hasUnsupportedGeometry(
      travelReport,
      "request.label",
      "motion.travel.easing",
    ),
  );
  assert.ok(
    _hasUnsupportedGeometry(
      travelReport,
      "result.value.response",
      "motion.travel.easing",
    ),
  );

  const overshoot = _patchSemantic({
    motion: {
      easingProfile: "authored",
      reveal: { easing: [0.3, 2, 0.6, 2] },
    },
  });
  const overshootReport = fixtures.report(preset, input, overshoot);
  assert.equal(overshootReport.ok, false);
  assert.ok(
    _hasUnsupportedGeometry(
      overshootReport,
      "request.label",
      "motion.reveal.easing",
    ),
  );
  assert.ok(
    _hasUnsupportedGeometry(
      overshootReport,
      "result.value.stored",
      "motion.reveal.easing",
    ),
  );

  const undershootProfile = _patchSemantic({
    motion: {
      easingProfile: "snappy",
      easingProfiles: { snappy: [0, -1, 1, -1] },
    },
  });
  const profileReport = fixtures.report(preset, input, undershootProfile);
  assert.ok(
    _hasUnsupportedGeometry(
      profileReport,
      "result.value.response",
      "motion.easingProfiles.snappy",
    ),
  );
});

test("cache reuse enforces rough box and rough shape attribution while preserving Classic admission", () => {
  const input = stockContracts[preset].defaultInput;
  const rough = { roughness: 2, bowing: 2, seed: 1, randomness: 1 };
  const roughBoxReport = fixtures.report(
    preset,
    input,
    _patchSemantic({ sketch: { box: rough } }),
  );
  assert.ok(
    _hasUnsupportedGeometry(
      roughBoxReport,
      "request.key.requester",
      "sketch.box",
    ),
  );
  assert.ok(
    _hasUnsupportedGeometry(
      roughBoxReport,
      "result.value.origin",
      "sketch.box",
    ),
  );
  assert.equal(
    roughBoxReport.issues.some((issue) => {
      return issue.slotId === "result.value.response";
    }),
    false,
  );

  const roughShapeReport = fixtures.report(
    preset,
    input,
    _patchSemantic({ sketch: { shape: rough } }),
  );
  assert.ok(
    _hasUnsupportedGeometry(
      roughShapeReport,
      "result.value.stored",
      "sketch.shape",
    ),
  );
  assert.ok(
    _hasUnsupportedGeometry(
      roughShapeReport,
      "result.value.response",
      "sketch.shape",
    ),
  );
  assert.equal(
    roughShapeReport.issues.some((issue) => {
      return issue.slotId === "systemLabels.requester";
    }),
    false,
  );

  const classicExtreme = _patchSemantic(
    {
      sketch: { box: rough, shape: rough },
      corner: { scale: 3 },
      stroke: { default: 12, emphasis: 12, scale: 3 },
      motion: {
        easingProfile: "authored",
        tempo: 0.8,
        reveal: { easing: [0.3, -1, 0.6, 2] },
        travel: { easing: [0.3, -1, 0.6, 2] },
      },
    },
    "arial",
  );
  assert.equal(fixtures.report(preset, input, classicExtreme).ok, true);
  assert.doesNotThrow(() => {
    return fixtures.render(preset, input, classicExtreme, 150);
  });
});
