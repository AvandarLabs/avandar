/** Every number is shown once, whole, and where its value stands. */
import assert from "node:assert/strict";
import test from "node:test";
import { getThemeTokens } from "../../RevisionRestore/__tests__/themeStage";
import {
  assertNear,
  getAxisX,
  getMarkedShape,
  getUncertaintyInk,
  INPUTS,
} from "./uncertaintyStage";

type Options = Parameters<typeof getUncertaintyInk>[0];

/** Every number one frame shows, in order, as often as it shows it. */
function _getShownNumbers(options: Options): number[] {
  return getUncertaintyInk(options)
    .labels.map(({ label }) => {
      return Number(label);
    })
    .filter(Number.isFinite)
    .sort((first, second) => {
      return first - second;
    });
}

test("every number is shown once, and both ends are numbered from the opening", () => {
  Object.entries(INPUTS).forEach(([inputName, input]) => {
    const { axis, estimate, reference, showValues } = input;
    const { lower, point, upper } = estimate;
    const getDistinct = (values: number[]) => {
      return [...new Set(values)].sort((first, second) => {
        return first - second;
      });
    };
    const ends = [axis.min, axis.max];
    assert.deepEqual(
      _getShownNumbers({ frame: 37, inputName }),
      getDistinct(showValues ? [...ends, point] : ends),
      `${inputName} f37`,
    );
    const values = reference
      ? [lower, point, upper, reference.value]
      : [lower, point, upper];
    assert.deepEqual(
      _getShownNumbers({ frame: 150, inputName }),
      getDistinct(showValues ? [...ends, ...values] : ends),
      `${inputName} f150`,
    );
  });
});

test("a bound on the ruler's end reads as the end's number until the band is there", () => {
  const { color } = getThemeTokens({
    themeName: "classic",
    presetId: "uncertainty-unfold",
  });
  const getFills = (frame: number) => {
    return getUncertaintyInk({ frame, inputName: "extreme-span" })
      .labels.filter(({ label }) => {
        return ["-1e+308", "1e+308"].includes(label);
      })
      .map(({ fill }) => {
        return fill;
      });
  };
  assert.deepEqual(getFills(86), [color.textMuted, color.textMuted]);
  assert.deepEqual(getFills(87), [color.text, color.text]);
});

test("hidden values keep only the ruler's end numbers", () => {
  const numbers = getUncertaintyInk({
    frame: 150,
    inputName: "hidden values",
  })
    .texts.map(({ label }) => {
      return label;
    })
    .filter((label) => {
      return Number.isFinite(Number(label));
    });
  assert.deepEqual(numbers.sort(), ["0", "10"]);
});

test("an end number keeps clear of a marker on the ruler's end", () => {
  const options = { frame: 150, inputName: "minimum" };
  const marker = getMarkedShape({ ...options, marker: "estimate-point" });
  const number = getUncertaintyInk(options).texts.find(({ label }) => {
    return label === "0";
  })!;
  assert.ok(marker.left - number.right >= 6);
});

test("no number takes more than two lines", () => {
  ["classic", "avandar", "figtree-studio", "inter-studio"].forEach(
    (themeName) => {
      Object.keys(INPUTS).forEach((inputName) => {
        getUncertaintyInk({ frame: 150, inputName, themeName })
          .texts.filter(({ label }) => {
            return Number.isFinite(Number(label));
          })
          .forEach(({ label, lines }) => {
            // Between the canvas's edge and a leader there is room for three.
            const isSqueezed =
              inputName === "tiny span at a long start" && label.length === 25;
            assert.ok(
              lines.length <= (isSqueezed ? 3 : 2),
              `${inputName} ${themeName}: ${label} takes ${lines.length}`,
            );
          });
      });
    },
  );
});

test("the longest numbers take two lines right under their own places", () => {
  const cases = {
    "longest numbers": [24, 23, 22],
    "longest ends": [25, 24],
    "longest hidden ends": [25],
  };
  Object.entries(cases).forEach(([inputName, lengths]) => {
    const { texts } = getUncertaintyInk({ frame: 150, inputName });
    const found = texts.filter(({ label, top }) => {
      return (
        lengths.includes(label.length) &&
        Number.isFinite(Number(label)) &&
        top > 300
      );
    });
    assert.ok(found.length >= lengths.length, inputName);
    found.forEach(({ label, lines, left, right }) => {
      assert.equal(lines.length, 2, `${inputName} ${label}`);
      assertNear({
        actual: (left + right) / 2,
        expected: getAxisX({ inputName, value: Number(label) }),
        tolerance: 0.5,
        context: `${inputName} ${label}`,
      });
    });
  });
});
