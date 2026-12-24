/** Where bars, rules, names and numbers stand. */
import assert from "node:assert/strict";
import test from "node:test";
import { prop } from "@avandar/utils";
import { getDashFromOpenings } from "../getDashFromOpenings";
import { assertTextsStandAtBars, getRule } from "./chartClearance";
import {
  BUILT_IN_THEMES,
  getFrames,
  getTheme,
  INPUTS,
  isDrawable,
  readFrame,
  themeNames,
  type InputName,
} from "./chartStage";
import type { Input } from "../ChartFocusEdit.schema";

const TREATMENTS: Array<Input["treatment"]> = [
  "direct-labels",
  "focus",
  "both",
];
const INPUT_NAMES = Object.keys(INPUTS) as InputName[];

themeNames.forEach((themeName) => {
  test(`labels end at zero and numbers at their bars under ${themeName}`, () => {
    INPUT_NAMES.forEach((inputName) => {
      const input: Input = INPUTS[inputName];
      if (input.treatment === "focus" || !isDrawable({ themeName, input })) {
        return;
      }
      const drawn = readFrame({ frame: 150, input, themeName });
      assertTextsStandAtBars({ drawn, input, name: inputName });
    });
  });

  test(`all treatments share one still plot under ${themeName}`, () => {
    (["endpoints", "long-numbers"] as const).forEach((inputName) => {
      const readPlot = (
        options: Readonly<{ frame: number; treatment: Input["treatment"] }>,
      ) => {
        const input = { ...INPUTS[inputName], treatment: options.treatment };
        const drawn = readFrame({ frame: options.frame, input, themeName });
        return {
          bars: [...drawn.bars],
          zero: getRule({ drawn, rule: "zero" }),
          maximum: getRule({ drawn, rule: "maximum" }),
        };
      };
      const first = readPlot({ frame: 45, treatment: "both" });
      TREATMENTS.forEach((treatment) => {
        [45, 60, 73, 90, 150, 167].forEach((frame) => {
          assert.deepEqual(readPlot({ frame, treatment }), first);
        });
      });
    });
  });
});

test("bars are as long as their share of the scale, zero included", () => {
  INPUT_NAMES.forEach((inputName) => {
    const input: Input = INPUTS[inputName];
    const drawn = readFrame({ frame: 150, input });
    const width =
      (getRule({ drawn, rule: "maximum" }).left +
        getRule({ drawn, rule: "maximum" }).right) /
        2 -
      344;
    input.categories.forEach(({ id, value }, row) => {
      const bar = drawn.bars.get(id)!;
      const share = (value / input.axisMaximum) * width;
      assert.ok(
        Math.abs(bar.right - bar.left - share) < 1e-6,
        `${inputName}: ${id} is ${bar.right - bar.left}, not ${share}`,
      );
      assert.equal((bar.top + bar.bottom) / 2, 184 + 72 * row);
    });
  });
});

test("the plot gives way only to numbers that need its room", () => {
  const getMaximum = (input: Input): number => {
    const { left, right } = getRule({
      drawn: readFrame({ frame: 150, input }),
      rule: "maximum",
    });
    return (left + right) / 2;
  };
  assert.equal(getMaximum(INPUTS.default), 744);
  assert.equal(getMaximum(INPUTS.endpoints), 744);
  assert.equal(getMaximum(INPUTS["hidden-values"]), 744);
  const narrowed = getMaximum(INPUTS["long-numbers"]);
  assert.ok(narrowed < 744 && narrowed > 680, `The plot ends at ${narrowed}`);
  assert.equal(
    getMaximum({ ...INPUTS["long-numbers"], showValueLabels: false }),
    744,
  );
});

test("the longest numbers in the largest type leave the plot its room", () => {
  const input: Input = {
    ...INPUTS["long-numbers"],
    axisMaximum: INPUTS["widest-scale"].axisMaximum,
  };
  ["font-step-xs-at-96", "large-studio-figures"].forEach((themeName) => {
    const { ink, texts } = readFrame({ frame: 150, input, themeName });
    const [zero, maximum] = ["zero", "maximum"].map((name) => {
      return ink.find(({ data }) => {
        return data["data-rule"] === name;
      })!;
    });
    assert.ok(maximum.left - zero.left > 235, `${themeName}: narrow plot`);
    const [first, last] = ["0", String(input.axisMaximum)].map((label) => {
      return texts.find((text) => {
        return text.label === label;
      })!;
    });
    // The reader rounds every character of Arial up, which hides 11 units.
    assert.ok(last.left - first.right >= 4, `${themeName}: ends of the scale`);
  });
});

test("a rule is open only in the rows whose numbers reach it", () => {
  const input: Input = INPUTS.endpoints;
  const getOpenRows = (frame: number): string[] => {
    const drawn = readFrame({ frame, input });
    return input.categories
      .filter((_category, row) => {
        const center = 184 + 72 * row;
        return !drawn.ink.some(({ data, top, bottom }) => {
          return (
            data["data-rule"] === "maximum" && top < center && bottom > center
          );
        });
      })
      .map(prop("value"))
      .map(String);
  };
  assert.deepEqual(getOpenRows(45), []);
  assert.deepEqual(getOpenRows(150), ["97"]);
});

test("a rule is only ever open between its own ends", () => {
  (["wide-focus", "endpoints", "long-numbers"] as const).forEach(
    (inputName) => {
      themeNames.forEach((themeName) => {
        const input: Input = INPUTS[inputName];
        const { markup } = readFrame({ frame: 150, input, themeName });
        const rules = markup.matchAll(
          /<g data-rule="([^"]*)"[^>]*>[\s\S]*?<\/g>/g,
        );
        [...rules].forEach(([rule, name]) => {
          const pattern = rule.match(/stroke-dasharray="([^"]*)"/)?.[1] ?? "";
          const lengths = pattern.split(" ").map(Number);
          assert.ok(
            lengths.every((length) => {
              return length >= 0;
            }),
            `${themeName} ${inputName}: ${name} has the dashes ${pattern}`,
          );
        });
      });
    },
  );
});

test("an opening past an end of a rule stops there", () => {
  const getDash = (spans: ReadonlyArray<readonly [number, number]>) => {
    const openings = spans.map(([top, bottom]) => {
      return { top, bottom };
    });
    return getDashFromOpenings({ top: 100, bottom: 200, openings });
  };
  assert.equal(getDash([[90, 120]]), "0 20 2000 0");
  assert.equal(getDash([[190, 230]]), "90 10 2000 0");
  assert.equal(
    getDash([
      [150, 160],
      [80, 110],
    ]),
    "0 10 40 10 2000 0",
  );
  // A label that only stands next to an end leaves the rule whole.
  assert.equal(getDash([[60, 90]]), undefined);
  assert.equal(getDash([[210, 230]]), undefined);
});

test("focus alone leaves every name and number in its place", () => {
  BUILT_IN_THEMES.forEach((themeName) => {
    const input: Input = INPUTS["long-rows-focus"];
    const getPlaces = (frame: number) => {
      const { names, numbers } = readFrame({ frame, input, themeName });
      return [...names, ...numbers].map(({ id, left, top, right, bottom }) => {
        return { id, left, top, right, bottom };
      });
    };
    const first = getPlaces(40);
    assert.equal(first.length, 10);
    getFrames({ from: 36, to: 179 }).forEach((frame) => {
      assert.deepEqual(getPlaces(frame), first, `${themeName} f${frame}`);
    });
  });
});

test("names line up in the outer lane and numbers in the rail at first", () => {
  BUILT_IN_THEMES.forEach((themeName) => {
    TREATMENTS.forEach((treatment) => {
      const input: Input = { ...INPUTS["long-rows"], treatment };
      const drawn = readFrame({ frame: 45, input, themeName });
      drawn.names.forEach(({ id, left, right }) => {
        assert.ok(Math.abs(right - 196) <= 3, `${id} ends at ${right}`);
        assert.ok(left >= 17, `${id} starts at ${left}`);
      });
      drawn.numbers.forEach(({ id, right }) => {
        assert.ok(Math.abs(right - 884) <= 3, `${id} ends at ${right}`);
      });
    });
  });
});

test("numbers take the size of the value type where it fits", () => {
  const themeName = "font-step-xs-at-36";
  const { value } = getTheme(themeName).semantic.text.graphic;
  const input: Input = INPUTS["long-rows"];
  const [number] = readFrame({ frame: 150, input, themeName }).numbers;
  assert.equal(value.fontSize, 36);
  assert.equal(number.text.fontSize, 36);
});
