import assert from "node:assert/strict";
import test from "node:test";
import { getBarInk } from "./barRaceInk";
import {
  BAR_RACE_INPUTS,
  getCalloutTexts,
  getElementFromMarkup,
  getFrames,
  getPaintedOpacity,
  renderBarRace,
} from "./barRaceMarkup";

/** From the frame the bars appear on to the last one before the loop fades. */
const SHOWN_FRAMES = getFrames({ from: 12, to: 167 });
const UNITS_PER_VALUE = 6;

/** Every text of a frame that is painted at full strength. */
function _getFullTexts(root: Element): string[] {
  return [...root.querySelectorAll("text")].flatMap((element) => {
    return getPaintedOpacity(element) > 0.99 ? [element.textContent ?? ""] : [];
  });
}

/** The painted lengths of the bars, on the scale they are drawn on. */
function _getValues(root: Element): number[] {
  return getBarInk(root).map(({ left, right }) => {
    return (right - left) / UNITS_PER_VALUE;
  });
}

/** What stands in the one place that names the period. */
function _getPeriods(root: Element): Array<string | null> {
  return [...root.querySelectorAll(`text[x="896"][y="580"]`)].map(
    ({ textContent }) => {
      return textContent;
    },
  );
}

(["default", "changed"] as const).forEach((name) => {
  test(`every name and value of ${name} is painted from f12 to the loop fade`, () => {
    const input = { ...BAR_RACE_INPUTS[name], showLegend: false };
    const missing = SHOWN_FRAMES.flatMap((frame) => {
      const root = getElementFromMarkup(renderBarRace({ frame, input }));
      const texts = _getFullTexts(root);
      const values = _getValues(root).map((value) => {
        return String(Math.round(value));
      });
      const names = input.bars.map(({ label }) => {
        return label;
      });
      return [...names, ...values]
        .filter((text) => {
          return !texts.includes(text);
        })
        .map((text) => {
          return `f${frame}: ${text}`;
        });
    });
    assert.deepEqual(missing, []);
  });
});

test("both periods read as the input gives them", () => {
  const getCallouts = (frame: number) => {
    return getCalloutTexts(renderBarRace({ frame })).map(({ text }) => {
      return text;
    });
  };
  getFrames({ from: 28, to: 51 }).forEach((frame) => {
    assert.deepEqual(
      getCallouts(frame),
      ["Alpha", "42", "Beta", "68", "Gamma", "34", "Delta", "53"],
      `f${frame}`,
    );
  });
  getFrames({ from: 116, to: 167 }).forEach((frame) => {
    assert.deepEqual(
      getCallouts(frame),
      ["Alpha", "86", "Beta", "72", "Gamma", "58", "Delta", "41"],
      `f${frame}`,
    );
  });
});

test("bars grow from f12 and stand on the ranks of their period", () => {
  const getTops = (frame: number): number[] => {
    return getBarInk(getElementFromMarkup(renderBarRace({ frame }))).map(
      ({ top }) => {
        return top;
      },
    );
  };
  const before = getElementFromMarkup(renderBarRace({ frame: 11 }));
  assert.deepEqual(_getValues(before), []);
  assert.deepEqual(getTops(12), [329, 175, 406, 252]);
  assert.deepEqual(getTops(51), [329, 175, 406, 252]);
  assert.deepEqual(getTops(116), [175, 252, 329, 406]);
  const first = _getValues(getElementFromMarkup(renderBarRace({ frame: 12 })));
  assert.ok(Math.min(...first) > 1, "f12 already shows a length");
  // The race sets out from f52: that frame still rests, the next one moves.
  const [resting, moving] = [52, 52.25].map((frame) => {
    return _getValues(getElementFromMarkup(renderBarRace({ frame })));
  });
  assert.deepEqual(resting, [42, 68, 34, 53]);
  assert.notDeepEqual(moving, resting);
});

test("bars with one name keep a callout, a mark and a line each", () => {
  const frames = getFrames({ from: 12, to: 167, step: 5 });
  frames.forEach((frame) => {
    const markup = renderBarRace({ frame, input: BAR_RACE_INPUTS.equal });
    const root = getElementFromMarkup(markup);
    const names = getCalloutTexts(markup).filter(({ text }) => {
      return text === "Twin";
    });
    assert.equal(names.length, 4, `f${frame}`);
    const marks = ["origin", "callout", "legend"].map((place) => {
      const shapes = [
        ...root.querySelectorAll(`[data-bar-glyph="${place}"]`),
      ].map((mark) => {
        return mark.innerHTML.replace(/-?[\d.]+/gu, "0");
      });
      return new Set(shapes).size;
    });
    // The diamond and the triangle are both paths, told apart by corners.
    assert.deepEqual(marks, [4, 4, 4], `f${frame}`);
    assert.equal(
      new Set(
        [...root.querySelectorAll("pattern path")].map((path) => {
          return path.getAttribute("d");
        }),
      ).size,
      4,
      `f${frame}: hatches`,
    );
    assert.equal(root.querySelectorAll("[data-bar-leader]").length, 4);
  });
});

test("the period is named in one place, and Period 02 only once it stands", () => {
  SHOWN_FRAMES.forEach((frame) => {
    const root = getElementFromMarkup(renderBarRace({ frame }));
    assert.deepEqual(
      _getPeriods(root),
      [frame < 116 ? "PERIOD 01 → 02" : "PERIOD 02"],
      `f${frame}`,
    );
  });
});

test("one bar stays on its row, without a legend", () => {
  const input = BAR_RACE_INPUTS.changed;
  SHOWN_FRAMES.forEach((frame) => {
    const root = getElementFromMarkup(renderBarRace({ frame, input }));
    const [bar, ...others] = getBarInk(root);
    assert.deepEqual([bar.top, others.length], [175, 0], `f${frame}`);
    assert.equal(root.querySelector(`[data-bar-glyph="legend"]`), null);
  });
  const settled = getElementFromMarkup(renderBarRace({ frame: 150, input }));
  assert.deepEqual(_getValues(settled), [25]);
});

test("a bar at zero is one tick at the origin with its name and value", () => {
  const zeros = [
    ...SHOWN_FRAMES.map((frame) => {
      return { frame, input: "ends", name: "Zero" } as const;
    }),
    // 100 to 0 has no length left from its arrival on.
    ...getFrames({ from: 116, to: 167 }).map((frame) => {
      return { frame, input: "against", name: "Falling" } as const;
    }),
  ];
  zeros.forEach(({ frame, input, name }) => {
    const markup = renderBarRace({ frame, input: BAR_RACE_INPUTS[input] });
    const bar = getElementFromMarkup(markup).querySelector(
      `[data-bar-value][data-bar="0"]`,
    );
    assert.ok(bar, `f${frame}`);
    // Beside its mask and its hatch the group only holds the tick.
    const painted = [...bar.children].filter(({ tagName }) => {
      return !["mask", "pattern"].includes(tagName.toLowerCase());
    });
    assert.deepEqual(
      painted.map((element) => {
        return [
          element.tagName.toLowerCase(),
          element.getAttribute("x1"),
          element.getAttribute("x2"),
        ];
      }),
      [["line", "76", "76"]],
      `f${frame}`,
    );
    const texts = getCalloutTexts(markup).map(({ text }) => {
      return text;
    });
    assert.equal(texts[texts.indexOf(name) + 1], "0", `f${frame}`);
  });
});
