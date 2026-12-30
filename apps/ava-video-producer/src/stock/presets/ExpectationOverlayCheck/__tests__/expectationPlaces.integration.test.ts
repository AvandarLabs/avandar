import assert from "node:assert/strict";
import test from "node:test";
import {
  getMarkedBox,
  getMarkedInk,
} from "../../ComponentMaterialReturn/__tests__/materialStage";
import { listFaintWords } from "../../GroupedValuePicker/__tests__/getWordContrastsFromMarkup";
import {
  getWordsFromMarkup,
  listWordClashes,
} from "../../GroupedValuePicker/__tests__/listWordClashes";
import { INK_THEMES } from "../../GroupedValuePicker/__tests__/makeCardStage";
import {
  getPaintedInkFromMarkup,
  isInside,
} from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import {
  drawExpectation,
  EXPECTATION_INPUTS,
  expectationStage,
  getExpectedWord,
} from "./expectationStage";
import type { Input } from "../ExpectationOverlayCheck.schema";

const { getTheme, paintThemes } = expectationStage;
const {
  default: usual,
  three,
  threeHinged,
  spaces,
  dense,
  denseHinged,
} = EXPECTATION_INPUTS;
const STAGE = { left: 0, top: 0, right: 960, bottom: 600 };

/** Three cases with every authored text at its longest, in one character. */
function _makeLongest(letter: string): Input {
  return {
    ...three,
    tests: three.tests.map((item) => {
      return {
        ...item,
        label: letter.repeat(24),
        inputLabel: letter.repeat(24),
        expected: letter.repeat(20),
        observed: item.observed === null ? null : letter.repeat(20),
      };
    }),
    labels: Object.fromEntries(
      Object.keys(three.labels).map((name) => {
        return [name, letter.repeat(22)];
      }),
    ) as Input["labels"],
    exampleLabel: letter.repeat(48),
  };
}

test("no word runs into a word, a line or the edge of the stage", () => {
  paintThemes.forEach((themeName) => {
    [three, threeHinged, dense, denseHinged].forEach((input, index) => {
      [42, 66, 150].forEach((frame) => {
        const markup = drawExpectation({ frame, input, themeName });
        assert.deepEqual(
          listWordClashes({ markup }),
          [],
          `${themeName} input ${index} f${frame}`,
        );
      });
    });
  });
});

test("the longest words of every field stay apart, whatever they are", () => {
  ["classic", "avandar", "figtree-studio", "inter-studio"].forEach(
    (themeName) => {
      ["W", "@", "m"].forEach((letter) => {
        const input = _makeLongest(letter);
        const markup = drawExpectation({ frame: 150, input, themeName });
        assert.deepEqual(listWordClashes({ markup }), [], themeName + letter);
      });
    },
  );
});

test("the result stands beside the pair it is about", () => {
  paintThemes.forEach((themeName) => {
    [three, dense].forEach((input) => {
      const markup = drawExpectation({ frame: 150, input, themeName });
      const words = getWordsFromMarkup(markup);
      input.tests.forEach(({ id }, index) => {
        const pair = ["data-expected-slot", "data-observed-slot"].map(
          (name) => {
            return getMarkedBox({ markup, name, value: id })!;
          },
        );
        const [{ top, left, right }, { bottom }] = pair;
        assert.ok(right - left < 390);
        const text = getExpectedWord({ input, index });
        const result = words.find((word) => {
          return (
            word.label === text &&
            word.left > right &&
            word.top >= top &&
            word.bottom <= bottom + 12
          );
        });
        assert.ok(result, `${themeName} ${index}`);
        assert.ok(result.left - right < 140, `${themeName} ${result.left}`);
      });
    });
  });
});

test("values, outlines and results have a column each", () => {
  paintThemes.forEach((themeName) => {
    [three, threeHinged].forEach((input) => {
      [43, 66, 88, 150].forEach((frame) => {
        const markup = drawExpectation({ frame, input, themeName });
        input.tests.forEach(({ id }) => {
          const read = (name: string) => {
            return getMarkedBox({ markup, name, value: id })!;
          };
          const slot = read("data-expected-slot");
          const outlines = ["data-expected-sheet", "data-observed-frame"].map(
            read,
          );
          const where = `${themeName} ${id} f${frame}`;
          outlines.forEach(({ left }) => {
            assert.ok(left > slot.right, where);
          });
          const marks = getMarkedInk({
            ink: getPaintedInkFromMarkup(markup),
            name: "data-state-glyph",
          });
          marks.forEach(({ left }) => {
            assert.ok(left > outlines[0].right, where);
          });
        });
      });
    });
  });
});

test("a value stays in its own slot, and an empty slot is dashed", () => {
  paintThemes.forEach((themeName) => {
    [three, dense].forEach((input) => {
      const markup = drawExpectation({ frame: 150, input, themeName });
      const words = getWordsFromMarkup(markup);
      input.tests.forEach(({ id, expected, observed }) => {
        const values = {
          "data-expected-slot": expected,
          "data-observed-slot": observed,
        };
        Object.entries(values).forEach(([name, value]) => {
          const slot = getMarkedBox({ markup, name, value: id })!;
          const inside = words.filter((word) => {
            return isInside(word, slot);
          });
          const where = `${themeName} ${id} ${name}`;
          assert.deepEqual(
            inside.map(({ label }) => {
              return label;
            }),
            value === null ? [] : [value],
            where,
          );
        });
      });
      const [, last = ""] = markup.split('data-observed-slot="un');
      assert.match(last.slice(0, 400), /stroke-dasharray/, themeName);
    });
  });
});

test("letters and spaces count, and a space can be seen", () => {
  const markup = drawExpectation({ frame: 150, input: spaces });
  assert.match(markup, /data-case="valid" data-state="mismatch"/);
  assert.match(markup, /text-decoration="underline"/);
});

test("everything painted is on the stage", () => {
  paintThemes.forEach((themeName) => {
    [66, 150].forEach((frame) => {
      const markup = drawExpectation({ frame, input: three, themeName });
      getPaintedInkFromMarkup(markup).forEach((box) => {
        assert.ok(isInside(box, STAGE), themeName);
      });
    });
  });
});

test("words can be read on what they stand on, in light themes too", () => {
  INK_THEMES.forEach((themeName) => {
    const { ground } = getTheme(themeName).semantic.color;
    [66, 150].forEach((frame) => {
      const markup = drawExpectation({ frame, input: three, themeName });
      const where = `${themeName} f${frame}`;
      assert.deepEqual(listFaintWords({ markup, ground }), [], where);
    });
  });
});

test("the mark of a missing value asks for no more than the others", () => {
  const ink = getPaintedInkFromMarkup(
    drawExpectation({ frame: 150, input: three }),
  );
  const read = (value: string) => {
    return getMarkedInk({ ink, name: "data-state-glyph", value });
  };
  const { highlight } = getTheme("classic").semantic.color;
  assert.ok(read("unobserved").length > 0);
  read("unobserved").forEach(({ color }) => {
    assert.notEqual(color, highlight);
  });
});

test("words keep the size of the theme where they have room", () => {
  const markup = drawExpectation({ frame: 150, input: usual });
  const sizes = [...markup.matchAll(/font-size="([^"]+)"/g)].map(([, size]) => {
    return Number(size);
  });
  assert.equal(Math.min(...sizes), 12);
  assert.equal(Math.max(...sizes), 16);
});
