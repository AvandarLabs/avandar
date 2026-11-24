/** Motion easing and rough-sketch checks for Document Region Drift Check. */
import assert from "node:assert/strict";
import test from "node:test";
import { getScopedVideoThemeSource } from "../../videoTheme/VideoThemeScope/getScopedVideoThemeSource/getScopedVideoThemeSource";
import { stockContracts } from "../registry/stockContracts";
import { getChartSource } from "./chartSlots.fixtures";
import { OutboxCacheDriftFixtures as fixtures } from "./OutboxCacheDriftFixtures";
import type { TextFitReport } from "../contracts/stockTextLayout/stockTextLayout.types";

const preset = "document-region-drift-check";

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

test("document region drift check rejects travel, reveal, and entrance easing overshoot and undershoot", () => {
  const input = stockContracts[preset].defaultInput;
  const travelOvershoot = _patchSemantic({
    motion: {
      easingProfile: "authored",
      travel: { easing: [0.3, 2, 0.6, 2] },
    },
  });
  const travelReport = fixtures.report(preset, input, travelOvershoot);
  assert.equal(travelReport.ok, false);
  assert.ok(
    _hasUnsupportedGeometry(
      travelReport,
      "current.header",
      "motion.travel.easing",
    ),
  );
  assert.equal(
    travelReport.issues.some((issue) => {
      return issue.slotId === "saved.page";
    }),
    false,
  );

  const revealProfile = _patchSemantic({
    motion: {
      easingProfile: "snappy",
      easingProfiles: { snappy: [0.3, -1, 0.7, 1] },
    },
  });
  const profileReport = fixtures.report(preset, input, revealProfile);
  assert.ok(
    _hasUnsupportedGeometry(
      profileReport,
      "saved.header",
      "motion.easingProfiles.snappy",
    ),
  );

  const entranceOvershoot = _patchSemantic({
    motion: {
      easingProfile: "authored",
      entrance: { easing: [0.3, -1, 0.7, 2] },
    },
  });
  const entranceReport = fixtures.report(preset, input, entranceOvershoot);
  assert.ok(
    _hasUnsupportedGeometry(
      entranceReport,
      "labels.review",
      "motion.entrance.easing",
    ),
  );
  assert.equal(
    entranceReport.issues.some((issue) => {
      return issue.slotId === "saved.header";
    }),
    false,
  );
});

test("document region drift check enforces rough box and rough shape while preserving Classic admission", () => {
  const input = stockContracts[preset].defaultInput;
  const rough = { roughness: 2, bowing: 2, seed: 1, randomness: 1 };
  const roughBoxReport = fixtures.report(
    preset,
    input,
    _patchSemantic({ sketch: { box: rough } }),
  );
  assert.ok(
    _hasUnsupportedGeometry(roughBoxReport, "saved.page", "sketch.box"),
  );
  assert.ok(
    _hasUnsupportedGeometry(roughBoxReport, "current.header", "sketch.box"),
  );

  const roughShapeReport = fixtures.report(
    preset,
    input,
    _patchSemantic({ sketch: { shape: rough } }),
  );
  assert.ok(
    _hasUnsupportedGeometry(roughShapeReport, "saved.header", "sketch.shape"),
  );
  assert.ok(
    _hasUnsupportedGeometry(roughShapeReport, "labels.review", "sketch.shape"),
  );
  assert.equal(
    roughShapeReport.issues.some((issue) => {
      return issue.slotId === "copy.context";
    }),
    false,
  );

  const classicExtreme = _patchSemantic(
    {
      sketch: { box: rough, shape: rough },
      corner: { scale: 3 },
      stroke: { outline: 12, emphasis: 12, scale: 3 },
      motion: {
        easingProfile: "authored",
        tempo: 0.8,
        reveal: { easing: [0.3, 2, 0.6, 2] },
        travel: { easing: [0.3, -1, 0.6, 2] },
        entrance: { easing: [0.3, -1, 0.6, 2] },
      },
    },
    "arial",
  );
  assert.equal(fixtures.report(preset, input, classicExtreme).ok, true);
  assert.doesNotThrow(() => {
    return fixtures.render(preset, input, classicExtreme, 150);
  });
});
