/** How the theme's type sizes, line height and letter spacing are painted. */
import assert from "node:assert/strict";
import test from "node:test";
import { prop } from "@avandar/utils";
import {
  BUILT_IN_THEMES,
  getTheme,
  INPUTS,
  readFrame,
  type InputName,
} from "./chartStage";
import type { DrawnText } from "../../../../../tests/helpers/getDrawnStockPaintFromMarkup/getDrawnStockPaintFromMarkup";
import type { Input } from "../ChartFocusEdit.schema";

/** The settled chart's texts by what they stand for. */
function _readTypes({
  themeName,
  inputName = "default",
}: Readonly<{ themeName: string; inputName?: InputName }>) {
  const input: Input = INPUTS[inputName];
  const drawn = readFrame({ frame: 150, input, themeName });
  const getText = (label: string): DrawnText => {
    const found = drawn.texts.find((text) => {
      return text.label === label;
    });
    assert.ok(found, `${themeName}: no ${label}`);
    return found;
  };
  const focused = input.categories.find(({ id }) => {
    return id === input.focusId;
  })!;
  const pointed = drawn.texts.find(({ label, top }) => {
    return label === focused.label && top < drawn.bars.get(focused.id)!.top - 8;
  });
  return {
    drawn,
    names: drawn.names.map(prop("text")),
    numbers: drawn.numbers.map(prop("text")),
    title: getText(input.headings.title),
    heading: getText(input.headings.after),
    unit: getText(input.unitLabel),
    maximum: getText(String(input.axisMaximum)),
    pointedSize: pointed?.fontSize,
  };
}

/** The different type sizes of some texts, without the noise of rounding. */
function _getSizes(texts: readonly DrawnText[]): number[] {
  return [
    ...new Set(
      texts.map(({ fontSize }) => {
        return Number(fontSize.toFixed(6));
      }),
    ),
  ];
}

test("the themes that ship set type as large as it always was", () => {
  BUILT_IN_THEMES.forEach((themeName) => {
    (["default", "long-rows", "dense"] as const).forEach((inputName) => {
      const read = _readTypes({ themeName, inputName });
      const { names, numbers, title, heading, unit, maximum } = read;
      assert.deepEqual(_getSizes(names), [14], themeName);
      assert.deepEqual(_getSizes(numbers), [14], themeName);
      assert.deepEqual(_getSizes([heading, unit, maximum]), [14], themeName);
      assert.equal(title.fontSize, 24, themeName);
      assert.equal(read.pointedSize, 14, themeName);
    });
  });
});

const ASKED_SIZES = {
  "larger-names": 18,
  "data-13": 13,
  "data-10": 10,
  "data-10-studio": 10,
};

Object.entries(ASKED_SIZES).forEach(([themeName, size]) => {
  test(`labels have the very size a theme asks for under ${themeName}`, () => {
    const { fontSize } = getTheme(themeName).semantic.text.graphic.data;
    assert.equal(fontSize, size);
    (["default", "long-rows"] as const).forEach((inputName) => {
      const read = _readTypes({ themeName, inputName });
      const { names, title, heading, unit, pointedSize } = read;
      assert.deepEqual(_getSizes([...names, heading, unit]), [size]);
      assert.ok(Math.abs(pointedSize! - size) < 1e-6);
      // The title keeps its lead, 24 to 14.
      const lead = title.fontSize / size;
      assert.ok(Math.abs(lead - 24 / 14) < 1e-6, `The title is ${lead} times`);
    });
  });
});

test("a title past the largest fixed size takes that size", () => {
  const { names, title } = _readTypes({ themeName: "data-20" });
  assert.deepEqual(_getSizes(names), [20]);
  assert.equal(title.fontSize, 32);
});

["font-step-3xs-at-36", "large-studio-names"].forEach((themeName) => {
  test(`every label grows with the data type under ${themeName}`, () => {
    const { fontSize } = getTheme(themeName).semantic.text.graphic.data;
    assert.equal(fontSize, 36);
    const { names, numbers, title, heading, unit, pointedSize } = _readTypes({
      themeName,
    });
    const [nameSize, ...others] = _getSizes(names);
    assert.deepEqual(others, [], "Names of one chart have one size");
    // The largest fixed sizes that keep clear of the next row or line.
    assert.equal(nameSize, 24);
    assert.equal(pointedSize, 24);
    assert.equal(heading.fontSize, 18);
    assert.equal(title.fontSize, 32);
    assert.equal(unit.fontSize, 24);
    assert.deepEqual(_getSizes(numbers), [14], "Numbers have their own size");
  });

  test(`long names only shrink as far as they must under ${themeName}`, () => {
    (["long-rows", "wrapped-wide"] as const).forEach((inputName) => {
      const { names } = _readTypes({ themeName, inputName });
      const [size] = _getSizes(names);
      assert.ok(size > 14 && size < 36, `Names are ${size}`);
      names.forEach(({ label, lines }) => {
        // Whole words, none of them broken in two.
        const words = lines.flatMap(({ text = "" }) => {
          return text.split(" ").filter(Boolean);
        });
        assert.deepEqual(words, label.split(" "));
      });
    });
  });
});

test("a long word stays whole in smaller type instead of breaking", () => {
  const input: Input = {
    ...INPUTS.default,
    categories: INPUTS.default.categories.map((category, index) => {
      return index === 0 ? { ...category, label: "Decontamination" } : category;
    }),
  };
  ["font-step-3xs-at-36", "large-studio-names"].forEach((themeName) => {
    const [name] = readFrame({ frame: 150, input, themeName }).names;
    assert.equal(name.text.lines.length, 1, themeName);
    assert.ok(name.text.fontSize > 14, `${themeName}: ${name.text.fontSize}`);
  });
});

["tracked-everywhere", "tracked-studio-figures"].forEach((themeName) => {
  test(`numbers and the scale keep their letter spacing under ${themeName}`, () => {
    const { letterSpacing } = getTheme(themeName).semantic.text.graphic.value;
    assert.equal(letterSpacing, 0.4);
    const plainName = /studio/.test(themeName) ? "inter-studio" : "classic";
    const [plain, spaced] = [plainName, themeName].map((name) => {
      const { drawn, maximum } = _readTypes({
        themeName: name,
        inputName: "long-rows",
      });
      return [...drawn.numbers.map(prop("text")), maximum];
    });
    assert.equal(spaced.length, 6);
    spaced.forEach(({ label, width, fontSize }, index) => {
      const added = (label.length - 1) * letterSpacing * fontSize;
      const grown = width - plain[index].width;
      assert.equal(fontSize, plain[index].fontSize, label);
      assert.ok(Math.abs(grown - added) < 0.6, `${label} grew by ${grown}`);
    });
  });
});

test("letters that a theme sets apart end where others do", () => {
  ["tracked-everywhere", "tracked-studio-figures"].forEach((themeName) => {
    const input: Input = INPUTS["long-rows"];
    const drawn = readFrame({ frame: 45, input, themeName });
    drawn.numbers.forEach(({ id, right }) => {
      assert.ok(Math.abs(right - 884) <= 3, `${themeName}: ${id} at ${right}`);
    });
    const [zero, maximum] = ["0", "10000"].map((label) => {
      return drawn.texts.find((text) => {
        return text.label === label && text.top > 534;
      })!;
    });
    const spacing = Number(maximum.attributes["letter-spacing"] ?? 0);
    const rules = drawn.ink.filter(({ data }) => {
      return data["data-rule"] === "maximum";
    });
    assert.ok(Math.abs(maximum.right - spacing - rules[0].right) <= 3);
    assert.ok(Math.abs(zero.left - 344) <= 2);
  });
});
