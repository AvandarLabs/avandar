import assert from "node:assert/strict";
import test from "node:test";
/** Release Repair Obligations painted spans, 12 faces, and legacy roles. */
import { propEq } from "@avandar/utils";
import { Motion } from "../../motion";
import { makeResolvedVideoThemeFromSource } from "../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import { makeVideoMotionFromTokens } from "../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import { getScopedVideoThemeSource } from "../../videoTheme/VideoThemeScope/getScopedVideoThemeSource/getScopedVideoThemeSource";
import { stockContracts } from "../registry/stockContracts";
import { getChartSource } from "./chartSlots.fixtures";
import { EvolutionReleaseFixtures as fixtures } from "./EvolutionReleaseFixtures";
import { GeneralFitTextFixtures } from "./GeneralFitTextFixtures";
import { assertGeospatialSlotPaint } from "./geospatialSlotAssertions";

const preset = "release-repair-obligations";

function _getReleasePaint(font: string) {
  const input = stockContracts[preset].defaultInput;
  const source = getChartSource(font);
  const motion = makeVideoMotionFromTokens(
    makeResolvedVideoThemeFromSource(source).semantic.motion,
  );
  const report = fixtures.report(preset, input, source);
  assert.equal(report.ok, true, `${font}:${JSON.stringify(report.issues)}`);
  return { input, source, motion, report };
}

type ReleasePaint = ReturnType<typeof _getReleasePaint>;

function _assertIssueRowsPaint(
  report: ReleasePaint["report"],
  markup: string,
  artifactX: number,
) {
  [0, 1].forEach((index) => {
    const rowY = 212 + index * 48;
    assertGeospatialSlotPaint(
      report.layouts[`artifact.issues.${index}.ordinal`],
      markup,
      { x: artifactX + 5, y: rowY + 4 },
    );
    assertGeospatialSlotPaint(
      report.layouts[`artifact.issues.${index}.label`],
      markup,
      { x: artifactX + 32, y: rowY },
    );
  });
}

function _assertReleaseFramePaint(paint: ReleasePaint, frame: number) {
  const { input, source, motion, report } = paint;
  const artifactX = Motion.mix({
    t: motion.ramp(frame, 91, motion.scale(39), motion.travel.easing),
    from: 60,
    to: 580,
  });
  const markup = fixtures.render(preset, input, source, frame);
  [
    "recipientLabel",
    "labels.resolved",
    "labels.open",
    "labels.ready",
    "labels.register",
    "labels.example",
  ].forEach((slotId) => {
    assertGeospatialSlotPaint(report.layouts[slotId], markup);
  });
  assertGeospatialSlotPaint(report.layouts["artifact.label"], markup, {
    x: artifactX + 20,
    y: 116,
  });
  assertGeospatialSlotPaint(report.layouts["labels.limitations"], markup, {
    x: artifactX + 20,
    y: 164,
  });
  _assertIssueRowsPaint(report, markup, artifactX);
  if (frame > 41) {
    [
      "register.1.ordinal",
      "register.1.label",
      "register.1.owner",
      "register.1.dueLabel",
    ].forEach((slotId) => {
      assertGeospatialSlotPaint(report.layouts[slotId], markup);
    });
  }
}

test("release repair obligations checked paint matches Node preflight across setup, unfold, travel, and delivered frames", () => {
  (["figtreeStudio", "inter", "jetbrainsMono"] as const).forEach((font) => {
    const paint = _getReleasePaint(font);
    [24, 72, 110, 150].forEach((frame) => {
      _assertReleaseFramePaint(paint, frame);
    });
  });
});

test("release repair obligations preserves measured spans across all twelve primary face instances", () => {
  const input = stockContracts[preset].defaultInput;
  (["figtreeStudio", "inter", "jetbrainsMono"] as const).forEach((font) => {
    (["400", "500", "600", "700"] as const).forEach((weight) => {
      const source = GeneralFitTextFixtures.source(font, weight, 0.04);
      const report = fixtures.report(preset, input, source);
      assert.equal(
        report.ok,
        true,
        `${font}/${weight}:${JSON.stringify(report.issues)}`,
      );
      const ordinal = report.layouts["artifact.issues.0.ordinal"];
      assert.ok(ordinal.profile === "generic");
      assert.equal(ordinal.style.font.fontId, font);
      assert.equal(ordinal.style.font.weight, Number(weight));
      const markup = fixtures.render(preset, input, source, 150);
      assertGeospatialSlotPaint(ordinal, markup, { x: 585, y: 216 });
      assertGeospatialSlotPaint(report.layouts["register.1.ordinal"], markup);
      assertGeospatialSlotPaint(report.layouts["labels.ready"], markup);
      assertGeospatialSlotPaint(report.layouts["labels.example"], markup);
    });
  });
});

test("release repair obligations preserves large valid legacy role edits in Classic while rejecting the generic counterpart", () => {
  const input = stockContracts[preset].defaultInput;
  const largeRolePatch = {
    text: {
      graphic: {
        data: {
          size: 32,
          weight: "700",
          letterSpacing: 0.4,
          stroke: 6,
        },
      },
    },
  };
  const classicLarge = getScopedVideoThemeSource({
    outer: getChartSource("arial", 1.5),
    inner: { patches: [{ other: { video: { semantic: largeRolePatch } } }] },
  });
  const classicReport = fixtures.report(preset, input, classicLarge);
  assert.equal(classicReport.ok, true, JSON.stringify(classicReport.issues));
  assert.doesNotThrow(() => {
    return fixtures.render(preset, input, classicLarge, 150);
  });

  const genericLarge = getScopedVideoThemeSource({
    outer: getChartSource("figtreeStudio", 1.5),
    inner: { patches: [{ other: { video: { semantic: largeRolePatch } } }] },
  });
  const genericReport = fixtures.report(preset, input, genericLarge);
  assert.equal(genericReport.ok, false);
  assert.ok(
    genericReport.issues.some(propEq("slotId", "artifact.issues.0.ordinal")) &&
      genericReport.issues.some(propEq("slotId", "register.1.ordinal")),
    JSON.stringify(genericReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, input, genericLarge, 150);
  }, /ordinal|label/);
});

test("release repair obligations rejects missing glyphs in both preflight and checked SSR drawing", () => {
  const base = stockContracts[preset].defaultInput;
  const unsupported = {
    ...base,
    recipientLabel: "界 team",
  };
  const source = getChartSource("figtreeStudio");
  const report = fixtures.report(preset, unsupported, source);
  assert.equal(report.ok, false);
  assert.ok(
    report.issues.some((issue) => {
      return (
        issue.slotId === "recipientLabel" &&
        issue.reason === "unsupported-sequence"
      );
    }),
  );
  assert.throws(() => {
    return fixtures.render(preset, unsupported, source, 150);
  }, /recipientLabel/);
});
