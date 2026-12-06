import assert from "node:assert/strict";
import test from "node:test";
/** Readiness Latch painted spans, 12 faces, Classic, and missing glyphs. */
import { propEq } from "@avandar/utils";
import { makeResolvedVideoThemeFromSource } from "../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import { makeVideoMotionFromTokens } from "../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import { getScopedVideoThemeSource } from "../../videoTheme/VideoThemeScope/getScopedVideoThemeSource/getScopedVideoThemeSource";
import { stockContracts } from "../registry/stockContracts";
import { ConflictLatchBlocksReportFixtures as fixtures } from "./ConflictLatchBlocksReportFixtures";
import { assertGeospatialSlotPaint } from "./geospatialSlotAssertions";

const preset = "readiness-latch";

type ReadinessInput = (typeof stockContracts)[typeof preset]["defaultInput"];
type ReadinessSource = ReturnType<typeof fixtures.theme>;
type ReadinessReport = ReturnType<typeof fixtures.report>;
type ReadinessMotion = ReturnType<typeof makeVideoMotionFromTokens>;

/**
 * Asserts the horizontal exchange at each frame: the shared action at its
 * release pose, the participant labels, and the copy for the frame.
 */
function _assertHorizontalFrames(
  options: Readonly<{
    input: ReadinessInput;
    source: ReadinessSource;
    report: ReadinessReport;
    motion: ReadinessMotion;
  }>,
): void {
  const { input, source, report, motion } = options;
  [36, 138, 150].forEach((frame) => {
    const markup = fixtures.render(preset, input, source, frame);
    const release = motion.ramp(
      frame,
      130,
      motion.scale(16),
      motion.travel.easing,
    );
    const resultPose = { x: 500 + 300 * release - 88, y: 500 - 16 };
    assertGeospatialSlotPaint(report.layouts.sharedAction, markup, resultPose);
    assertGeospatialSlotPaint(report.layouts["participants.0.label"], markup);
    assertGeospatialSlotPaint(
      report.layouts["participants.0.workUnits"],
      markup,
    );
    assertGeospatialSlotPaint(
      report.layouts["participants.0.unitLabel"],
      markup,
    );
    assertGeospatialSlotPaint(
      report.layouts[frame >= 122 ? "copy.released" : "copy.held"],
      markup,
    );
    assertGeospatialSlotPaint(report.layouts["copy.example"], markup);
  });
}

/**
 * Asserts the vertical exchange once it settles: the shared action and both
 * participants' readiness states.
 */
function _assertVerticalSettled(
  options: Readonly<{
    font: string;
    input: ReadinessInput;
    source: ReadinessSource;
  }>,
): void {
  const { font, input, source } = options;
  const verticalReport = fixtures.report(preset, input, source);
  assert.equal(
    verticalReport.ok,
    true,
    `vertical/${font}:${JSON.stringify(verticalReport.issues)}`,
  );
  const verticalMarkup = fixtures.render(preset, input, source, 150);
  assertGeospatialSlotPaint(
    verticalReport.layouts.sharedAction,
    verticalMarkup,
  );
  assertGeospatialSlotPaint(
    verticalReport.layouts["participants.0.ready"],
    verticalMarkup,
  );
  assertGeospatialSlotPaint(
    verticalReport.layouts["participants.1.waiting"],
    verticalMarkup,
  );
}

test("readiness latch checked paint matches Node preflight across upstream, mid-travel, and settled poses", () => {
  const base = stockContracts[preset].defaultInput;
  const horizontalInput = { ...base, showWorkValues: true };
  const verticalInput = stockContracts[preset].fixtures[3].input;
  (["figtreeStudio", "inter", "jetbrainsMono"] as const).forEach((font) => {
    const source = fixtures.theme(font);
    const theme = makeResolvedVideoThemeFromSource(source);
    const horizontalReport = fixtures.report(preset, horizontalInput, source);
    assert.equal(
      horizontalReport.ok,
      true,
      `horizontal/${font}:${JSON.stringify(horizontalReport.issues)}`,
    );

    const motion = makeVideoMotionFromTokens(theme.semantic.motion);
    _assertHorizontalFrames({
      input: horizontalInput,
      source,
      report: horizontalReport,
      motion,
    });
    _assertVerticalSettled({ font, input: verticalInput, source });
  });
});

test("readiness latch paints measured ribbon, result, and caption slots across all twelve primary face instances", () => {
  const input = {
    ...stockContracts[preset].defaultInput,
    showWorkValues: true,
  };
  (["figtreeStudio", "inter", "jetbrainsMono"] as const).forEach((font) => {
    ([400, 500, 600, 700] as const).forEach((weight) => {
      const source = getScopedVideoThemeSource({
        outer: fixtures.theme(font, 1.5),
        inner: {
          patches: [
            {
              other: {
                video: {
                  semantic: {
                    text: {
                      graphic: {
                        data: { weight, letterSpacing: 0.02 },
                      },
                    },
                  },
                },
              },
            },
          ],
        },
      });
      const report = fixtures.report(preset, input, source);
      assert.equal(
        report.ok,
        true,
        `${font}/${weight}:${JSON.stringify(report.issues)}`,
      );
      const labelLayout = report.layouts["participants.0.label"];
      assert.ok(labelLayout.profile === "generic");
      assert.equal(labelLayout.style.font.fontId, font);
      assert.equal(labelLayout.style.font.weight, weight);
      const markup = fixtures.render(preset, input, source, 150);
      assertGeospatialSlotPaint(labelLayout, markup);
      assertGeospatialSlotPaint(
        report.layouts["participants.0.workUnits"],
        markup,
      );
      assertGeospatialSlotPaint(report.layouts["copy.released"], markup);
    });
  });
});

test("readiness latch retains Classic unbounded work-value text while generic rejects oversized value collision", () => {
  const input = {
    ...stockContracts[preset].defaultInput,
    showWorkValues: true,
  };
  const hugeData = (font: string) => {
    return getScopedVideoThemeSource({
      outer: fixtures.theme(font),
      inner: {
        patches: [
          {
            other: {
              video: {
                semantic: {
                  text: {
                    graphic: {
                      data: { size: 96 },
                    },
                  },
                },
              },
            },
          },
        ],
      },
    });
  };
  assert.equal(fixtures.report(preset, input, hugeData("arial")).ok, true);
  assert.doesNotThrow(() => {
    return fixtures.render(preset, input, hugeData("arial"), 150);
  });
  const genericReport = fixtures.report(preset, input, hugeData("inter"));
  assert.equal(genericReport.ok, false);
  assert.ok(
    genericReport.issues.some(propEq("slotId", "participants.0.workUnits")),
    JSON.stringify(genericReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, input, hugeData("inter"), 150);
  }, /participants\.0\.workUnits/);
});

test("readiness latch rejects missing glyphs in both preflight and checked SSR drawing", () => {
  const base = stockContracts[preset].defaultInput;
  const unsupported = {
    ...base,
    sharedAction: "界",
  };
  const source = fixtures.theme("figtreeStudio");
  const report = fixtures.report(preset, unsupported, source);
  assert.equal(report.ok, false);
  assert.ok(
    report.issues.some((issue) => {
      return (
        issue.slotId === "sharedAction" &&
        issue.reason === "unsupported-sequence"
      );
    }),
  );
  assert.throws(() => {
    return fixtures.render(preset, unsupported, source, 150);
  }, /sharedAction/);
});
