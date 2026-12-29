import assert from "node:assert/strict";
import test from "node:test";
import { propEq } from "@avandar/utils";
import { getWordsFromMarkup } from "../../GroupedValuePicker/__tests__/listWordClashes";
import {
  getDistance,
  isInside,
  isOverlapping,
} from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import { getQuarterFrames } from "../../PrivateCaseConversation/__tests__/makePresetStage";
import {
  drawExpectation,
  EXPECTATION_INPUTS,
  expectationStage,
  getExpectedWord,
  getOutlines,
  listTexts,
} from "./expectationStage";
import type { Shot } from "./expectationStage";

const { timingThemes } = expectationStage;
const {
  default: usual,
  changed,
  three,
  threeHinged,
  spaces,
} = EXPECTATION_INPUTS;
const { hingeUnobserved, matchWithoutMarks } = EXPECTATION_INPUTS;
/** An opacity from which a word or a mark counts as fully readable. */
const READABLE = 0.9;
const [MATCH, MISMATCH, UNTESTED] = [0, 1, 2];

/** Every result word of a frame that can be seen at all. */
function _listVerdicts(
  shot: Readonly<Shot>,
): Array<{ label: string; opacity: number }> {
  const { labels } = shot.input ?? usual;
  const words = [labels.match, labels.mismatch, labels.untested];
  return listTexts(shot).filter(({ label, opacity }) => {
    return words.includes(label) && opacity > 0;
  });
}

test("the cases come one after another, and stand by f42", () => {
  timingThemes.forEach((themeName) => {
    const labels = (frame: number): number => {
      return listTexts({ frame, input: three, themeName }).filter(
        ({ opacity }) => {
          return opacity >= READABLE;
        },
      ).length;
    };
    assert.equal(labels(11.75), 1, themeName);
    // The title, and four texts and two values for each of the three cases,
    // of which one has no observed value.
    assert.equal(labels(42), 1 + 3 * 6 - 1, themeName);
  });
  const count = (frame: number): number => {
    const seen = listTexts({ frame, input: three }).filter(({ opacity }) => {
      return opacity > 0;
    });
    return three.tests.filter(({ label }) => {
      return seen.some(propEq("label", label));
    }).length;
  };
  assert.deepEqual([11.75, 12, 20, 28].map(count), [0, 1, 2, 3]);
});

test("both values stay in their places, clear of the moving outline", () => {
  timingThemes.forEach((themeName) => {
    const isClassic = themeName === "classic";
    [three, threeHinged].forEach((input) => {
      const read = (frame: number) => {
        const markup = drawExpectation({ frame, input, themeName });
        return getWordsFromMarkup(markup);
      };
      const parked = read(42.75);
      const frames = isClassic
        ? getQuarterFrames({ from: 43, to: 108 })
        : [43, 52, 61, 70, 79, 88, 94, 101, 108];
      frames.forEach((frame) => {
        const words = read(frame);
        assert.deepEqual(words, parked, `${themeName} f${frame}`);
        input.tests.forEach((_item, index) => {
          const shot = { frame, input, themeName, index };
          const { expected } = getOutlines(shot);
          assert.ok(expected);
          words.forEach((word) => {
            const where = `${themeName} ${word.label} f${frame}`;
            assert.ok(!isOverlapping(word, expected), where);
          });
        });
      });
      parked.forEach((word, index) => {
        parked.slice(index + 1).forEach((other) => {
          assert.ok(!isOverlapping(word, other), word.label);
        });
      });
    });
  });
});

test("the outline lies around the observed one, unless nobody looked", () => {
  timingThemes.forEach((themeName) => {
    [three, threeHinged].forEach((input) => {
      [MATCH, MISMATCH].forEach((index) => {
        const { expected, observed } = getOutlines({
          frame: 88,
          input,
          themeName,
          index,
        });
        assert.ok(isInside(observed!, expected!), `${themeName} ${index}`);
      });
      getQuarterFrames({ from: 43, to: 109 })
        .filter((_frame, step) => {
          return themeName === "classic" || step % 16 === 0;
        })
        .forEach((frame) => {
          const shot = { frame, input, themeName, index: UNTESTED };
          const { expected, observed } = getOutlines(shot);
          const distance = getDistance(expected!, observed!);
          assert.ok(distance > 2, `${themeName} f${frame} ${distance}`);
        });
    });
  });
});

test("a match stays on, and a difference lifts off a little", () => {
  timingThemes.forEach((themeName) => {
    [three, threeHinged].forEach((input) => {
      const read = (options: { frame: number; index: number }) => {
        return getOutlines({ input, themeName, ...options });
      };
      const landed = read({ frame: 88, index: MATCH });
      [92, 101, 108, 109, 150].forEach((frame) => {
        assert.deepEqual(read({ frame, index: MATCH }), landed, themeName);
      });
      assert.deepEqual(
        read({ frame: 89, index: MISMATCH }),
        read({ frame: 88, index: MISMATCH }),
      );
      [108, 109, 150].forEach((frame) => {
        const { expected, observed } = read({ frame, index: MISMATCH });
        const distance = getDistance(expected!, observed!);
        assert.ok(distance > 0.5 && distance < 20, `${themeName} ${distance}`);
      });
    });
  });
});

test("the outline moves from f43 on, and never back or in a leap", () => {
  timingThemes.forEach((themeName) => {
    const frames = getQuarterFrames({ from: 43, to: 88 });
    const tops = frames.map((frame) => {
      return getOutlines({ frame, themeName, index: MATCH }).expected!.top;
    });
    const before = getOutlines({ frame: 30, themeName, index: MATCH });
    assert.equal(tops[0], before.expected!.top, themeName);
    assert.ok(tops[8] > tops[0], themeName);
    const steps = tops.slice(1).map((top, step) => {
      return top - tops[step];
    });
    assert.ok(Math.min(...steps) >= -1e-6, themeName);
    const [last, previous] = [steps.at(-1)!, steps.at(-2)!];
    assert.ok(last <= previous * 1.5 + 0.2, themeName);
  });
});

test("a hinge keeps one edge fixed for the whole turn", () => {
  timingThemes.forEach((themeName) => {
    threeHinged.tests.forEach((_item, index) => {
      const input = threeHinged;
      const read = (frame: number) => {
        return getOutlines({ frame, input, themeName, index }).expected!;
      };
      // Folded back over the edge at first, so the edge is its lower one.
      const edge = read(43).bottom;
      const thickness = 5.5;
      const frames = getQuarterFrames({ from: 43, to: 108 }).filter(
        (_frame, step) => {
          return themeName === "classic" || step % 16 === 0;
        },
      );
      frames.forEach((frame) => {
        const { top, bottom } = read(frame);
        const drift = Math.min(Math.abs(bottom - edge), Math.abs(top - edge));
        assert.ok(drift <= thickness, `${themeName} f${frame} ${drift}`);
        assert.ok(bottom - top >= 1, `${themeName} f${frame} is gone`);
      });
    });
  });
});

test("the result is named once its case has come to rest, and at once", () => {
  timingThemes.forEach((themeName) => {
    [three, threeHinged, changed, hingeUnobserved, spaces].forEach((input) => {
      [43, 88, 100, 108, 108.75].forEach((frame) => {
        const where = `${themeName} f${frame}`;
        assert.deepEqual(_listVerdicts({ frame, input, themeName }), [], where);
      });
      const expected = input.tests.map((_item, index) => {
        return { label: getExpectedWord({ input, index }), opacity: 1 };
      });
      [109, 150].forEach((frame) => {
        const shot = { frame, input, themeName };
        assert.deepEqual(
          _listVerdicts(shot),
          expected,
          `${themeName} f${frame}`,
        );
      });
    });
  });
});

test("everything stands still from f109 to the loop fade", () => {
  timingThemes.forEach((themeName) => {
    [three, threeHinged].forEach((input) => {
      const settled = drawExpectation({ frame: 109, input, themeName });
      [110.25, 130, 150].forEach((frame) => {
        const now = drawExpectation({ frame, input, themeName });
        assert.ok(now === settled, `${themeName} f${frame}`);
      });
    });
  });
});

test("marks come with the words, and only where they are wanted", () => {
  const read = (shot: Readonly<Shot>): string[] => {
    return [
      ...drawExpectation(shot).matchAll(/data-state-glyph="([^"]*)"/g),
    ].map(([, state]) => {
      return state;
    });
  };
  assert.deepEqual(read({ frame: 108.75, input: three }), []);
  assert.deepEqual(read({ frame: 109, input: three }), [
    "match",
    "mismatch",
    "unobserved",
  ]);
  assert.deepEqual(read({ frame: 150, input: matchWithoutMarks }), []);
  assert.equal(
    _listVerdicts({ frame: 150, input: matchWithoutMarks }).length,
    2,
  );
});

test("the outline takes the time the theme gives it", () => {
  const [slow, fast] = ["slow-tempo", "fast-tempo"].map((themeName) => {
    return getOutlines({ frame: 60, themeName, index: MATCH }).expected!.top;
  });
  assert.ok(fast > slow + 5, `${fast} ${slow}`);
});
