import assert from "node:assert/strict";
import test from "node:test";
import { getWordsFromMarkup } from "../../GroupedValuePicker/__tests__/listWordClashes";
import {
  getPaintedInkFromMarkup,
  isInside,
} from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import { getQuarterFrames } from "../../PrivateCaseConversation/__tests__/makePresetStage";
import {
  getCard,
  getPublicMarkup,
  getReleasesFromMarkup,
  SUPPRESSION_INPUTS,
  suppressionStage,
} from "./suppressionStage";
import type { Input } from "../MinimumCountMapSuppression.schema";

const { draw, getTheme, timingThemes } = suppressionStage;

type Shot = { frame: number; input?: Input; themeName?: string };

function _draw({
  input = SUPPRESSION_INPUTS.default,
  ...shot
}: Readonly<Shot>): string {
  return draw({ input, ...shot });
}

function _getTexts(shot: Readonly<Shot>): string[] {
  return getWordsFromMarkup(_draw(shot)).map(({ label }) => {
    return label;
  });
}

/** How far each gate is shut, from 0 to 1, where rects can be read. */
function _getGates(shot: Readonly<Shot>): number[] {
  return [
    ..._draw(shot).matchAll(/<rect [^>]*data-threshold-shutter="[^>]*>/g),
  ].map(([tag]) => {
    const [, width] = tag.match(/ width="([^"]*)"/)!;
    return Number(width) / 44;
  });
}

/** The states of the public cells, in the order of the input. */
function _getStates(shot: Readonly<Shot>): string[] {
  return [..._draw(shot).matchAll(/data-public-state="([^"]*)"/g)].map(
    ([, state]) => {
      return state;
    },
  );
}

/** Themes that draw plain rects, whose width can be read. */
const smoothThemes = timingThemes.filter((themeName) => {
  return getTheme(themeName).semantic.sketch.shape.roughness === 0;
});

test("local cells, rule and key come in at f12 and stand by f43", () => {
  const texts = [
    "Cell A",
    "2",
    "6",
    "≥5",
    "Below release threshold",
    "Reported zero",
    "No data",
  ];
  timingThemes.forEach((themeName) => {
    const before = _getTexts({ frame: 11.75, themeName });
    const first = _getTexts({ frame: 12, themeName });
    const stand = _getTexts({ frame: 43, themeName });
    texts.forEach((text) => {
      assert.ok(!before.includes(text), `${themeName} ${text}`);
      assert.ok(first.includes(text), `${themeName} ${text}`);
      assert.ok(stand.includes(text), `${themeName} ${text}`);
    });
    assert.equal(
      _draw({ frame: 43, themeName }),
      _draw({ frame: 43.75, themeName }),
      themeName,
    );
  });
});

test("each gate stays undecided until f44 and is shut or open by f70", () => {
  smoothThemes.forEach((themeName) => {
    [12, 30, 43.75].forEach((frame) => {
      const shot = { frame, themeName };
      assert.deepEqual(_getGates(shot), [0.5, 0.5, 0.5, 0.5], themeName);
      assert.doesNotMatch(_draw(shot), /data-gate-hatch/);
    });
    assert.ok(_getGates({ frame: 44, themeName })[0] > 0.5, themeName);
    [70, 71, 120].forEach((frame) => {
      assert.deepEqual(
        _getGates({ frame, themeName }),
        [1, 0, 0, 0],
        themeName,
      );
    });
    assert.match(_draw({ frame: 70, themeName }), /data-gate-hatch="0"/);
    let previous = _getGates({ frame: 43.75, themeName });
    getQuarterFrames({ from: 44, to: 70 }).forEach((frame) => {
      const gates = _getGates({ frame, themeName });
      assert.ok(gates[0] >= previous[0], `${themeName} f${frame}`);
      gates.slice(1).forEach((gate, index) => {
        assert.ok(gate <= previous[index + 1], `${themeName} f${frame}`);
      });
      previous = gates;
    });
  });
});

test("nothing is public before f71, and every sign stands on that frame", () => {
  timingThemes.forEach((themeName) => {
    [0, 12, 43, 60, 70, 70.75].forEach((frame) => {
      const markup = _draw({ frame, themeName });
      const onRight = getWordsFromMarkup(getPublicMarkup(markup));
      assert.deepEqual(onRight, [], `${themeName} f${frame}`);
      assert.deepEqual(_getStates({ frame, themeName }), [], themeName);
    });
    assert.deepEqual(
      _getStates({ frame: 71, themeName }),
      ["suppressed", "released", "zero", "missing"],
      themeName,
    );
    const signs = getPaintedInkFromMarkup(_draw({ frame: 71, themeName }))
      .filter(({ data }) => {
        return data["data-public-sign"] !== undefined;
      })
      .map(({ data, opacity }) => {
        assert.equal(opacity, 1, themeName);
        return data["data-public-sign"];
      });
    assert.deepEqual([...new Set(signs)], ["suppressed", "zero", "missing"]);
    assert.deepEqual(
      _draw({ frame: 90, themeName }),
      _draw({ frame: 165, themeName }),
      themeName,
    );
  });
});

test("released counts land at f90 and every four frames after it", () => {
  const input = SUPPRESSION_INPUTS.released;
  timingThemes.forEach((themeName) => {
    const rest = getReleasesFromMarkup(_draw({ frame: 150, input, themeName }));
    assert.equal(rest.length, 6, themeName);
    rest.forEach(({ index, word }) => {
      const landing = 90 + 4 * index;
      const getPlace = (frame: number) => {
        const markup = _draw({ frame, input, themeName });
        const { left, top } = getReleasesFromMarkup(markup)[index].word;
        return { left, top };
      };
      const { left, top } = word;
      const where = `${themeName} ${index}`;
      assert.ok(isInside(word, getCard({ index, isPublic: true })), where);
      assert.deepEqual(getPlace(landing), { left, top }, where);
      assert.notDeepEqual(getPlace(landing - 0.25), { left, top }, where);
    });
    [110, 114, 140, 165].forEach((frame) => {
      assert.equal(
        _draw({ frame, input, themeName }),
        _draw({ frame: 150, input, themeName }),
        `${themeName} f${frame}`,
      );
    });
  });
});

test("only released counts travel, straight from their gate", () => {
  const frames = getQuarterFrames({ from: 71, to: 90 });
  smoothThemes.forEach((themeName) => {
    let previous = 0;
    let steps: number[] = [];
    frames.forEach((frame) => {
      const markup = _draw({ frame, themeName });
      const releases = getReleasesFromMarkup(markup);
      const where = `${themeName} f${frame}`;
      assert.deepEqual(
        releases.map(({ index, word }) => {
          return [index, word.label];
        }),
        [[1, "6"]],
        where,
      );
      // The zero is part of its cell from the first frame on.
      const zeros = getWordsFromMarkup(getPublicMarkup(markup)).filter(
        ({ label }) => {
          return label === "0";
        },
      );
      assert.equal(zeros.length, 1, where);
      assert.ok(isInside(zeros[0], getCard({ index: 2, isPublic: true })));
      const [{ word }] = releases;
      const middle = (word.left + word.right) / 2;
      assert.ok(frame > 71 || Math.abs(middle - 315) < 40, where);
      assert.ok(middle >= previous - 1e-6, where);
      steps = [...steps, middle - previous];
      previous = middle;
    });
    assert.ok(Math.abs(previous - 825) < 1, themeName);
    assert.ok(Math.max(...steps.slice(1)) < 120, themeName);
  });
});

test("hidden local counts release the same number from the same gate", () => {
  getQuarterFrames({ from: 71, to: 92 }).forEach((frame) => {
    const { hidden } = SUPPRESSION_INPUTS;
    const markup = _draw({ frame, input: hidden });
    assert.equal(getPublicMarkup(markup), getPublicMarkup(_draw({ frame })));
    const local = getWordsFromMarkup(markup).filter(({ left, top }) => {
      return left < 434 && top > 155 && top < 480;
    });
    local.forEach(({ label }) => {
      assert.ok(/^Cell/.test(label) || label === "6", label);
    });
    const [{ visible }] = getReleasesFromMarkup(markup);
    visible.forEach(({ left, top }) => {
      assert.ok(left >= 434 || top > 250, `f${frame} ${top}`);
    });
  });
});

test("the rule releases a count that reaches it and holds back any below", () => {
  const getSettled = (name: keyof typeof SUPPRESSION_INPUTS): string[] => {
    return _getStates({ frame: 150, input: SUPPRESSION_INPUTS[name] });
  };
  const [held, out, zero, missing] = [
    "suppressed",
    "released",
    "zero",
    "missing",
  ];
  assert.deepEqual(getSettled("equal"), [held, out, zero, missing]);
  assert.deepEqual(getSettled("stricter"), [held, held, zero, missing]);
  assert.deepEqual(getSettled("changed"), [held, held, zero, missing]);
  assert.deepEqual(getSettled("two"), [out, out, zero, missing]);
  assert.deepEqual(getSettled("small"), [held, held, held, held]);
  assert.deepEqual(getSettled("dense"), [missing, zero, held, out, out, out]);
});
