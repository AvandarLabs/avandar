import assert from "node:assert/strict";
import test from "node:test";
import { listWordOpacities } from "../../BoundaryRegroupingEffect/__tests__/listWordOpacities";
import { getUnion } from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import { getQuarterFrames } from "../../PrivateCaseConversation/__tests__/makePresetStage";
import {
  drawExperiment,
  EXPERIMENT_INPUT_NAMES,
  EXPERIMENT_INPUTS,
  experimentStage,
  getBall,
  getMarkedInk,
  getRulerX,
  listFlagXs,
  listTexts,
} from "./experimentStage";

const { timingThemes } = experimentStage;
const {
  default: usual,
  changed,
  crowded,
  dense,
  farStop,
  fractionsNearEnds,
} = EXPERIMENT_INPUTS;
const RESULT_MARKS = [
  "data-observation-distance",
  "data-distance-bracket",
  "data-prediction-difference",
];

/** Everything that tells the answer on a frame: marks and words. */
function _listResults(shot: Parameters<typeof drawExperiment>[0]): string[] {
  const { input = usual } = shot;
  const markup = drawExperiment(shot);
  const { observation, origin } = input.labels;
  return [
    ...RESULT_MARKS.filter((name) => {
      return markup.includes(`${name}=`);
    }),
    ...listTexts(shot).filter((text) => {
      return text === observation && text !== origin;
    }),
  ];
}

test("each flag lands on its own frame, and its line comes with it", () => {
  timingThemes.forEach((themeName) => {
    [usual, crowded, fractionsNearEnds, changed].forEach((input) => {
      input.learners.forEach(({ id, predictionDistance }, index) => {
        const landing = 48 + index * 6;
        const x = getRulerX({ distance: predictionDistance, input });
        const where = `${themeName} ${id} f${landing}`;
        const read = (frame: number) => {
          const markup = drawExperiment({ frame, input, themeName });
          return {
            x: listFlagXs(markup)[index],
            line: getMarkedInk({
              markup,
              name: "data-prediction-drop",
              value: id,
            }),
          };
        };
        const [before, after, late] = [landing - 0.25, landing, 150].map(read);
        assert.equal(before.line.length, 0, where);
        assert.ok(before.x < x, `${where} still on its way`);
        [after, late].forEach(({ x: flagX, line }) => {
          assert.ok(Math.abs(flagX - x) < 1e-9, where);
          assert.ok(line.length > 0, where);
          line.forEach(({ left, right, opacity }) => {
            assert.ok(Math.abs((left + right) / 2 - x) <= 1, where);
            assert.ok(opacity >= 0.9, `${where} ${opacity}`);
          });
        });
      });
    });
  });
});

test("flags only move toward their place, and no sooner than f30", () => {
  timingThemes.forEach((themeName) => {
    const read = (frame: number) => {
      return listFlagXs(drawExperiment({ frame, themeName }));
    };
    assert.deepEqual(read(30), read(12), themeName);
    getQuarterFrames({ from: 30, to: 70 }).reduce((previous, frame) => {
      const flags = read(frame);
      flags.forEach((x, index) => {
        const target = getRulerX({
          distance: usual.learners[index].predictionDistance,
        });
        assert.ok(x >= previous[index] - 1e-9, `${themeName} f${frame}`);
        assert.ok(x <= target + 1e-9, `${themeName} f${frame}`);
      });
      return flags;
    }, read(30));
  });
});

test("at f83 all lines stand on the ruler, the ball is parked, no result", () => {
  timingThemes.forEach((themeName) => {
    const markup = drawExperiment({ frame: 83, themeName });
    [593 + 1 / 3, 450 + 2150 / 9, 450 + 3010 / 9].forEach((x, index) => {
      const line = getMarkedInk({
        markup,
        name: "data-prediction-drop",
        value: usual.learners[index].id,
      });
      const { left, right, bottom } = getUnion(line)!;
      const ruler = getUnion(getMarkedInk({ markup, name: "data-ruler" }))!;
      assert.ok(Math.abs((left + right) / 2 - x) <= 1, `${themeName} ${x}`);
      assert.ok(bottom >= ruler.top, `${themeName} reaches the ruler`);
    });
    assert.deepEqual(
      getBall(markup),
      getBall(drawExperiment({ frame: 12, themeName })),
    );
    assert.deepEqual(_listResults({ frame: 83, themeName }), []);
  });
});

test("nothing of the result shows before f116, and all of it then", () => {
  timingThemes.forEach((themeName) => {
    [usual, changed, dense, farStop, fractionsNearEnds].forEach((input) => {
      [0, 14, 83, 94, 108, 115, 115.75].forEach((frame) => {
        assert.deepEqual(
          _listResults({ frame, input, themeName }),
          [],
          `${themeName} f${frame}`,
        );
      });
      const markup = drawExperiment({ frame: 116, input, themeName });
      const stop = getRulerX({ distance: input.observationDistance, input });
      const marks = getMarkedInk({ markup, name: "data-observation-distance" });
      const { left, right } = getUnion(marks)!;
      assert.ok(Math.abs((left + right) / 2 - stop) < 1, themeName);
      assert.ok(Math.abs(getBall(markup).x - stop) < 1e-9, themeName);
      marks.forEach(({ opacity }) => {
        assert.ok(opacity >= 0.9, themeName);
      });
      listWordOpacities(markup).forEach(({ label, opacity }) => {
        assert.ok(opacity >= 0.9, `${themeName} ${label} ${opacity}`);
      });
      const texts = listTexts({ frame: 116, input, themeName });
      const value = `${input.observationDistance} ${input.track.unit}`;
      [input.labels.observation, value].forEach((text) => {
        assert.ok(texts.includes(text), `${themeName} ${text}`);
      });
    });
  });
});

test("the ball leaves the ramp at f94 and comes to rest on the stop", () => {
  timingThemes.forEach((themeName) => {
    [usual, farStop, fractionsNearEnds, crowded].forEach((input) => {
      const stop = getRulerX({ distance: input.observationDistance, input });
      const read = (frame: number) => {
        return getBall(drawExperiment({ frame, input, themeName }));
      };
      const [parked, joined, stopped] = [84, 94, 116].map(read);
      assert.ok(Math.abs(joined.x - 450) < 1e-9, `${themeName} f94`);
      assert.ok(Math.abs(joined.y - stopped.y) < 1e-9, `${themeName} f94`);
      assert.ok(parked.x < 450 && parked.y < joined.y, themeName);
      const xs = getQuarterFrames({ from: 84, to: 116 }).map((frame) => {
        return read(frame).x;
      });
      xs.slice(1).forEach((x, index) => {
        const where = `${themeName} f${84.25 + index / 4}`;
        assert.ok(x >= xs[index] - 1e-9 && x <= stop + 1e-9, where);
      });
      const [last, step] = [
        xs[xs.length - 1] - xs[xs.length - 5],
        xs[xs.length - 5] - xs[xs.length - 9],
      ];
      assert.ok(last <= 1.5 * step + 0.5, `${themeName} ${step} ${last}`);
    });
  });
});

test("a ball that stays at zero is on the ramp until f116", () => {
  timingThemes.forEach((themeName) => {
    const read = (frame: number) => {
      return getBall(drawExperiment({ frame, input: changed, themeName }));
    };
    const rest = read(116);
    assert.ok(Math.abs(rest.x - 450) < 1e-9, themeName);
    [94, 105, 115].forEach((frame) => {
      const { x, y } = read(frame);
      assert.ok(x < 450 && y < rest.y, `${themeName} f${frame} on the ramp`);
    });
    assert.deepEqual(read(150), rest);
  });
});

test("the differences are exact and never tell a hidden prediction", () => {
  const texts = listTexts({ frame: 116, input: fractionsNearEnds });
  ["35.1 example cm", "0.1 example cm"].forEach((text) => {
    assert.ok(texts.includes(text), `${text} in ${texts.join(", ")}`);
  });
  [true, false].forEach((showDistanceDifferences) => {
    [true, false].forEach((showPredictionValues) => {
      const input = { ...usual, showDistanceDifferences, showPredictionValues };
      const shown = listTexts({ frame: 150, input });
      ["12 example cm", "20 example cm", "28 example cm"].forEach((value) => {
        assert.equal(shown.includes(value), showPredictionValues, value);
      });
      ["6 example cm", "2 example cm", "10 example cm"].forEach((value) => {
        assert.equal(shown.includes(value), showDistanceDifferences, value);
      });
      const brackets = getMarkedInk({
        markup: drawExperiment({ frame: 150, input }),
        name: "data-distance-bracket",
      });
      assert.equal(brackets.length > 0, showDistanceDifferences);
    });
  });
});

test("a slower tempo gives the walks more time and moves no landing", () => {
  assert.notEqual(
    drawExperiment({ frame: 40, themeName: "slow-tempo" }),
    drawExperiment({ frame: 40 }),
  );
  [48, 54, 60, 66, 83, 116, 150].forEach((frame) => {
    const [usualX, slowX] = [undefined, "slow-tempo"].map((themeName) => {
      return listFlagXs(drawExperiment({ frame, themeName }));
    });
    const landed = Math.min(3, Math.floor((frame - 42) / 6));
    assert.deepEqual(slowX.slice(0, landed), usualX.slice(0, landed));
  });
});

test("the picture is settled from f116 to the loop fade", () => {
  timingThemes.forEach((themeName) => {
    EXPERIMENT_INPUT_NAMES.forEach((name) => {
      const input = EXPERIMENT_INPUTS[name];
      const read = (frame: number) => {
        return drawExperiment({ frame, input, themeName });
      };
      [116, 117.25, 140].forEach((frame) => {
        assert.equal(read(frame), read(150), `${themeName} ${name} f${frame}`);
      });
    });
  });
});
