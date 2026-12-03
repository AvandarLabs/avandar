import assert from "node:assert/strict";
import test from "node:test";
import { makeResolvedVideoThemeFromSource } from "../../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import { makeVideoMotionFromTokens } from "../../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import { getScopedVideoThemeSource } from "../../../videoTheme/VideoThemeScope/getScopedVideoThemeSource/getScopedVideoThemeSource";
import { getTextFitReportFromContent } from "../../contracts/stockTextLayout/getTextFitReportFromContent";
import { DECISION_TIMING } from "../../presets/DecisionFork/decisionGeometry";
import { DecisionForkPaintAssertions } from "./DecisionForkPaintAssertions";
import { DecisionForkTestFixtures } from "./DecisionForkTestFixtures";

const {
  contract: CONTRACT,
  source: _source,
  slots: _slots,
  render: _render,
  gapSource: _gapSource,
} = DecisionForkTestFixtures;
const { assertPaint: _assertPaint } = DecisionForkPaintAssertions;

test("scenario paint reserves the stem's actual top through its independent rise", () => {
  const input = { ...CONTRACT.defaultInput, scenarioLabel: "gggg" };
  const source = getScopedVideoThemeSource({
    outer: _source("figtreeStudio"),
    inner: {
      patches: [
        {
          components: { DecisionFork: { defaultProps: { lineGap: 8 } } },
          other: {
            video: {
              semantic: { text: { graphic: { secondary: { size: 48 } } } },
            },
          },
        },
      ],
    },
  });
  const report = getTextFitReportFromContent({
    item: "decision-fork",
    revision: 0,
    slots: _slots(input, "figtreeStudio", source),
  });
  assert.equal(report.ok, false);
  assert.ok(
    report.issues.some(({ slotId, reason }) => {
      return slotId === "scenarioLabel" && reason === "height-overflow";
    }),
    JSON.stringify(report.issues),
  );
});

test("the actual fixed card admits Circuit wide glyphs while Grove needs a forbidden third baseline", () => {
  const input = {
    ...CONTRACT.defaultInput,
    branches: CONTRACT.defaultInput.branches.map((branch, index) => {
      return index ? branch : { ...branch, condition: `${"W".repeat(23)}g` };
    }),
  };
  const grove = getTextFitReportFromContent({
    item: "decision-fork",
    revision: 0,
    slots: _slots(input, "figtreeStudio", _gapSource()),
  });
  assert.equal(grove.ok, false);
  assert.ok(
    grove.issues.some(({ slotId, reason }) => {
      return slotId === "branches.0.condition" && reason === "height-overflow";
    }),
    JSON.stringify(grove.issues),
  );
  _assertPaint(input, "jetbrainsMono");
});

test("mixed Classic heading neighbors reject certification with canonical related identity", () => {
  const source = getScopedVideoThemeSource({
    outer: _gapSource(),
    inner: {
      patches: [
        {
          other: {
            video: {
              semantic: {
                text: { graphic: { question: { family: "arial" } } },
              },
            },
          },
        },
      ],
    },
  });
  const report = getTextFitReportFromContent({
    item: "decision-fork",
    revision: 0,
    slots: _slots(CONTRACT.defaultInput, "figtreeStudio", source),
  });
  assert.equal(report.ok, false);
  assert.deepEqual(
    report.issues[0].relatedSlots?.map(({ slotId, fieldPath }) => {
      return [slotId, fieldPath];
    }),
    [["prompt", ["prompt"]]],
  );
  assert.equal(report.issues[0].field, "legacy-neighbor");
});

test("uncertified scale-arrival stem geometry stays explicit while Classic paints it unchanged", () => {
  ["figtreeStudio", "arial"].forEach((font) => {
    const source = getScopedVideoThemeSource({
      outer: _gapSource(font),
      inner: {
        patches: [
          {
            other: {
              video: { semantic: { motion: { entranceStyle: "scale" } } },
            },
          },
        ],
      },
    });
    const report = getTextFitReportFromContent({
      item: "decision-fork",
      revision: 0,
      slots: _slots(CONTRACT.defaultInput, font, source),
    });
    assert.equal(report.ok, font === "arial");
    if (font === "figtreeStudio") {
      assert.ok(
        report.issues.some(({ slotId, reason, field }) => {
          return (
            slotId === "scenarioLabel" &&
            reason === "unsupported-geometry" &&
            field === "motion.entranceStyle"
          );
        }),
      );
    } else {
      assert.match(
        _render(CONTRACT.defaultInput, font, 13, source),
        /transform-box:fill-box/,
      );
    }
  });
});

test("native gate stroke and outcome-card outline bound neighboring condition and selection ink", () => {
  const input = {
    ...CONTRACT.defaultInput,
    branches: CONTRACT.defaultInput.branches.map((branch, index) => {
      return index
        ? branch
        : { ...branch, condition: "W W W W W W W W W W W W" };
    }),
  };
  const source = getScopedVideoThemeSource({
    outer: _gapSource(),
    inner: {
      patches: [
        { components: { DecisionFork: { defaultProps: { gateWidth: 80 } } } },
      ],
    },
  });
  const report = getTextFitReportFromContent({
    item: "decision-fork",
    revision: 0,
    slots: _slots(input, "figtreeStudio", source),
  });
  assert.equal(report.ok, false);
  assert.ok(
    report.issues.some(({ slotId, reason }) => {
      return slotId === "branches.0.condition" && reason === "height-overflow";
    }),
    JSON.stringify(report.issues),
  );
  const large = getScopedVideoThemeSource({
    outer: _gapSource(),
    inner: {
      patches: [
        {
          other: {
            video: {
              semantic: { text: { graphic: { secondary: { size: 60 } } } },
            },
          },
        },
      ],
    },
  });
  const selection = getTextFitReportFromContent({
    item: "decision-fork",
    revision: 0,
    slots: _slots(CONTRACT.defaultInput, "figtreeStudio", large),
  });
  assert.ok(
    selection.issues.some(({ slotId, reason }) => {
      return slotId === "selectionLabel" && reason === "height-overflow";
    }),
    JSON.stringify(selection.issues),
  );
});

test("active text effects are named unsupported geometry while Classic retains its filter", () => {
  ["figtreeStudio", "arial"].forEach((font) => {
    const source = getScopedVideoThemeSource({
      outer: _gapSource(font),
      inner: {
        patches: [
          {
            other: {
              video: {
                atomic: {
                  textShadow: {
                    fork: { offsetX: 0, offsetY: 2, blur: 4, alpha: 0.5 },
                  },
                },
                semantic: {
                  text: {
                    graphic: {
                      choice: { textShadow: "$atomic.textShadow.fork" },
                    },
                  },
                },
              },
            },
          },
        ],
      },
    });
    const report = getTextFitReportFromContent({
      item: "decision-fork",
      revision: 0,
      slots: _slots(CONTRACT.defaultInput, font, source),
    });
    assert.equal(report.ok, font === "arial");
    if (font !== "arial") {
      assert.ok(
        report.issues.some(({ field, reason }) => {
          return reason === "unsupported-geometry" && field === "text-effect";
        }),
      );
    } else {
      assert.match(
        _render(CONTRACT.defaultInput, font, 150, source),
        /filter="url\(#stock-graphic-/,
      );
    }
  });
});

test("rough card and stem boundaries name the actual authored geometry fields", () => {
  const source = getScopedVideoThemeSource({
    outer: _gapSource(),
    inner: {
      patches: [
        {
          components: {
            Edge: { defaultProps: { sketch: "$sketch.profile.rough" } },
          },
          other: {
            video: { semantic: { sketch: { box: "$sketch.profile.rough" } } },
          },
        },
      ],
    },
  });
  const report = getTextFitReportFromContent({
    item: "decision-fork",
    revision: 0,
    slots: _slots(CONTRACT.defaultInput, "figtreeStudio", source),
  });
  assert.equal(report.ok, false);
  assert.ok(
    report.issues.some(({ slotId, field, reason }) => {
      return (
        slotId === "scenarioLabel" &&
        field === "components.Edge.sketch" &&
        reason === "unsupported-geometry"
      );
    }),
  );
  assert.ok(
    report.issues.some(({ slotId, field, reason }) => {
      return (
        slotId === "branches.0.condition" &&
        field === "sketch.box" &&
        reason === "unsupported-geometry"
      );
    }),
  );
});

test("gate clearance follows the renderer's exact duration and list stagger at every tested tempo", () => {
  const input = {
    ...CONTRACT.defaultInput,
    branches: CONTRACT.defaultInput.branches.map((branch, index) => {
      return index === 2 ? { ...branch, condition: "W".repeat(24) } : branch;
    }),
  };
  [0.25, 0.5, 1, 2].forEach((tempo) => {
    [0.25, 1, 3].forEach((staggerScale) => {
      const source = getScopedVideoThemeSource({
        outer: _gapSource(),
        inner: {
          patches: [
            {
              components: { DecisionFork: { defaultProps: { gateWidth: 16 } } },
              other: {
                video: { semantic: { motion: { tempo, staggerScale } } },
              },
            },
          ],
        },
      });
      const theme = makeResolvedVideoThemeFromSource(source);
      const motion = makeVideoMotionFromTokens(theme.semantic.motion);
      const endFrame =
        DECISION_TIMING.conditionArrival +
        2 * motion.stagger.list +
        motion.entrance.duration;
      const report = getTextFitReportFromContent({
        item: "decision-fork",
        revision: 0,
        slots: _slots(input, "figtreeStudio", source),
      });
      assert.equal(
        report.ok,
        endFrame <= DECISION_TIMING.gateClose,
        `${tempo}/${staggerScale}/${endFrame}: ${JSON.stringify(report.issues)}`,
      );
    });
  });
});
