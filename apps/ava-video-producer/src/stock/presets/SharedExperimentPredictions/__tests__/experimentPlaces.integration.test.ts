import assert from "node:assert/strict";
import test from "node:test";
import {
  getArmCounts,
  getPeopleFromMarkup,
} from "../../../primitives/PersonGlyph/__tests__/getPeopleFromMarkup";
import { listFaintWords } from "../../GroupedValuePicker/__tests__/getWordContrastsFromMarkup";
import { getWordsFromMarkup } from "../../GroupedValuePicker/__tests__/listWordClashes";
import { INK_THEMES } from "../../GroupedValuePicker/__tests__/makeCardStage";
import { getPaintedContrast } from "../../PrivateCaseConversation/__tests__/getPaintedContrast";
import {
  getDistance,
  getPaintedInkFromMarkup,
  getUnion,
  isInside,
  isOverlapping,
} from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import { getQuarterFrames } from "../../PrivateCaseConversation/__tests__/makePresetStage";
import {
  drawExperiment,
  EXPERIMENT_INPUT_NAMES,
  EXPERIMENT_INPUTS,
  experimentStage,
  getBall,
  getMarkedInk,
  getPaintThemesForInput,
  getRulerX,
} from "./experimentStage";

const { getTheme, paintThemes } = experimentStage;
const { default: usual, crowded, dense, farStop } = EXPERIMENT_INPUTS;
const STAGE = { left: 0, top: 0, right: 960, bottom: 600 };

test("everything painted is on the stage", () => {
  EXPERIMENT_INPUT_NAMES.forEach((name) => {
    getPaintThemesForInput(name).forEach((themeName) => {
      [14, 44, 96, 150].forEach((frame) => {
        const input = EXPERIMENT_INPUTS[name];
        const markup = drawExperiment({ frame, input, themeName });
        getPaintedInkFromMarkup(markup).forEach((box) => {
          assert.ok(isInside(box, STAGE), `${themeName} ${name} f${frame}`);
        });
      });
    });
  });
});

test("every learner has two arms, walking and standing", () => {
  [usual, dense].forEach((input) => {
    getQuarterFrames({ from: 12, to: 72 }).forEach((frame) => {
      const people = getPeopleFromMarkup(drawExperiment({ frame, input }));
      assert.equal(people.length, input.learners.length, `f${frame}`);
      people.forEach((person) => {
        const { clear, apart } = getArmCounts(person);
        assert.deepEqual({ clear, apart }, { clear: 2, apart: 2 }, `f${frame}`);
        assert.equal(person.addedArms.length, 1, `f${frame} holds the pole`);
      });
    });
  });
});

test("no line leads through a flag, its number or a learner", () => {
  [usual, crowded, dense].forEach((input) => {
    ["classic", "thickest-lines"].forEach((themeName) => {
      getQuarterFrames({ from: 46, to: 72 })
        .concat(150)
        .forEach((frame) => {
          const markup = drawExperiment({ frame, input, themeName });
          const where = `${themeName} f${frame}`;
          input.learners.forEach(({ id }) => {
            const lines = getMarkedInk({
              markup,
              name: "data-prediction-drop",
              value: id,
            });
            input.learners.forEach(({ id: other }) => {
              if (other === id) {
                return;
              }
              ["data-prediction-id", "data-experiment-learner"]
                .flatMap((name) => {
                  return getMarkedInk({ markup, name, value: other });
                })
                .forEach((part) => {
                  lines.forEach((line) => {
                    assert.ok(
                      !isOverlapping(line, part),
                      `${where} ${id} ${other}`,
                    );
                  });
                });
            });
          });
        });
    });
  });
});

test("the ball rolls on the ruler and strikes nothing on its way", () => {
  ["classic", "thickest-lines", "heavy-lines"].forEach((themeName) => {
    [usual, crowded, farStop, dense].forEach((input) => {
      getQuarterFrames({ from: 84, to: 118 }).forEach((frame) => {
        const markup = drawExperiment({ frame, input, themeName });
        const { x, y, radius } = getBall(markup);
        const ball = {
          left: x - radius,
          right: x + radius,
          top: y - radius,
          bottom: y + radius,
        };
        const where = `${themeName} f${frame}`;
        [
          "data-prediction-drop",
          "data-observation-distance",
          "data-prediction-id",
          "data-experiment-learner",
          "data-distance-bracket",
        ].forEach((name) => {
          getMarkedInk({ markup, name }).forEach((part) => {
            assert.ok(!isOverlapping(ball, part), `${where} ${name}`);
          });
        });
        if (frame >= 94) {
          const ruler = getUnion(getMarkedInk({ markup, name: "data-ruler" }))!;
          const gap = ruler.top - ball.bottom;
          assert.ok(Math.abs(gap) < 0.5, `${where} on the ruler ${gap}`);
        }
      });
    });
  });
});

test("each end of the ruler has its own number", () => {
  EXPERIMENT_INPUT_NAMES.forEach((name) => {
    getPaintThemesForInput(name).forEach((themeName) => {
      const input = EXPERIMENT_INPUTS[name];
      const markup = drawExperiment({ frame: 14, input, themeName });
      const words = getWordsFromMarkup(markup);
      const { top, bottom } = getUnion(
        getMarkedInk({ markup, name: "data-ruler" }),
      )!;
      [
        { text: "0", x: 450 },
        { text: `${input.track.maximum} ${input.track.unit}`, x: 880 },
      ].forEach(({ text, x }) => {
        const word = words.find(({ label }) => {
          return label === text;
        });
        const where = `${themeName} ${name} ${text}`;
        assert.ok(word, where);
        const end = { left: x, right: x, top, bottom };
        // A theme may set the last letter apart from the end too.
        assert.ok(getDistance(word, end) <= 18, where);
      });
    });
  });
});

test("the result stands by the stop, at both ends of the ruler too", () => {
  EXPERIMENT_INPUT_NAMES.forEach((name) => {
    getPaintThemesForInput(name).forEach((themeName) => {
      const input = EXPERIMENT_INPUTS[name];
      const markup = drawExperiment({ frame: 150, input, themeName });
      const x = getRulerX({ distance: input.observationDistance, input });
      const leader = getUnion(
        getMarkedInk({ markup, name: "data-observation-leader" }),
      );
      const where = `${themeName} ${name}`;
      assert.ok(leader, where);
      assert.ok(Math.abs((leader.left + leader.right) / 2 - x) <= 1, where);
      const words = getWordsFromMarkup(markup);
      const value = `${input.observationDistance} ${input.track.unit}`;
      [input.labels.observation, value].forEach((text) => {
        const word = words.filter(({ label }) => {
          return label === text;
        });
        const isBeside = word.some((box) => {
          // A theme may set the last letter apart from the leader too.
          return getDistance(box, leader) <= 18;
        });
        assert.ok(isBeside, `${where} ${text}`);
      });
    });
  });
});

test("the answer stands out more than the ruler and the lines to it", () => {
  paintThemes.forEach((themeName) => {
    const { ground, accent } = getTheme(themeName).semantic.color;
    const markup = drawExperiment({ frame: 150, themeName });
    const getContrast = (name: string): number => {
      const [{ color, opacity }] = getMarkedInk({ markup, name });
      return getPaintedContrast({ fill: color, opacity, ground });
    };
    const ball = getContrast("data-ball-distance");
    assert.ok(getContrast("data-ruler") <= ball + 1e-6, themeName);
    if (accent === getTheme("classic").semantic.color.accent) {
      assert.ok(getContrast("data-prediction-drop") <= ball, themeName);
    }
  });
});

test("words can be read on what they stand on, in light themes too", () => {
  INK_THEMES.forEach((themeName) => {
    const { ground } = getTheme(themeName).semantic.color;
    [14, 83, 116].forEach((frame) => {
      const markup = drawExperiment({ frame, input: farStop, themeName });
      const where = `${themeName} f${frame}`;
      assert.deepEqual(listFaintWords({ markup, ground }), [], where);
    });
  });
});
