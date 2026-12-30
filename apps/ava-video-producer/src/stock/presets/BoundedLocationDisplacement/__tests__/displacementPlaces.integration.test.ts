import assert from "node:assert/strict";
import test from "node:test";
import { listLineStrikes } from "../../GeometryDetailBudget/__tests__/listLineStrikes";
import { listFaintWords } from "../../GroupedValuePicker/__tests__/getWordContrastsFromMarkup";
import {
  getWordsFromMarkup,
  listWordClashes,
} from "../../GroupedValuePicker/__tests__/listWordClashes";
import { INK_THEMES } from "../../GroupedValuePicker/__tests__/makeCardStage";
import { getPaintedContrast } from "../../PrivateCaseConversation/__tests__/getPaintedContrast";
import {
  getPaintedInkFromMarkup,
  getUnion,
  isInside,
  isOverlapping,
  type Ink,
} from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import {
  DISPLACEMENT_INPUT_NAMES,
  DISPLACEMENT_INPUTS,
  displacementStage,
} from "./displacementStage";

const { draw, getTheme, paintThemes } = displacementStage;
const MARK_NAMES = [
  "data-local-original",
  "data-local-moved",
  "data-public-position",
];

function _isNamed(name: string): (ink: Ink) => boolean {
  return ({ data }) => {
    return data[name] !== undefined;
  };
}

DISPLACEMENT_INPUT_NAMES.forEach((name) => {
  test(`no words run into words, marks or lines in any theme: ${name}`, () => {
    const input = DISPLACEMENT_INPUTS[name];
    paintThemes.forEach((themeName) => {
      [35, 78, 150].forEach((frame) => {
        const markup = draw({ frame, input, themeName });
        const where = `${name} ${themeName} f${frame}`;
        assert.deepEqual(listWordClashes({ markup }), [], where);
        assert.deepEqual(listLineStrikes(markup), [], where);
      });
    });
  });
});

test("every word can be read on the ground in any theme", () => {
  INK_THEMES.forEach((themeName) => {
    const { ground } = getTheme(themeName).semantic.color;
    [35, 78, 150].forEach((frame) => {
      const input = DISPLACEMENT_INPUTS.default;
      const markup = draw({ frame, input, themeName });
      const where = `${themeName} f${frame}`;
      assert.deepEqual(listFaintWords({ markup, ground }), [], where);
    });
  });
});

/** The frames, the signs and the numbers on both maps. */
function _getMapParts(shot: Parameters<typeof draw>[0]) {
  const markup = draw(shot);
  const ink = getPaintedInkFromMarkup(markup);
  const frames = ["local", "display"].map((map) => {
    return getUnion(
      ink.filter(({ data }) => {
        return data["data-map-frame"] === map;
      }),
    )!;
  });
  const marks = MARK_NAMES.flatMap((name) => {
    return ink.filter(_isNamed(name));
  });
  const numbers = getWordsFromMarkup(markup).filter(
    ({ label, top, bottom }) => {
      const isOnMap = top > frames[0].top && bottom < frames[0].bottom;
      return isOnMap && /^[123]$/.test(label);
    },
  );
  return { frames, marks, numbers };
}

const MAP_SHOTS = paintThemes.flatMap((themeName) => {
  return DISPLACEMENT_INPUT_NAMES.map((name) => {
    const input = DISPLACEMENT_INPUTS[name];
    return { where: `${name} ${themeName}`, input, themeName, frame: 150 };
  });
});

test("marks, lines and numbers stay inside the frames of their maps", () => {
  MAP_SHOTS.forEach(({ where, ...shot }) => {
    const { frames, marks, numbers } = _getMapParts(shot);
    const [local, display] = frames.map(({ left, right }) => {
      return right - left;
    });
    assert.ok(Math.abs(local - display) < 4, `${where} equal frames`);
    const numPlaces = 2 * shot.input.locations.length;
    assert.ok(marks.length >= numPlaces, where);
    assert.equal(numbers.length, numPlaces, where);
    [...marks, ...numbers].forEach((part) => {
      const isInFrame = frames.some((frame) => {
        return isInside(part, frame);
      });
      assert.ok(isInFrame, `${where} ${JSON.stringify(part)}`);
    });
  });
});

test("no number stands on a sign", () => {
  MAP_SHOTS.forEach(({ where, ...shot }) => {
    const { marks, numbers } = _getMapParts(shot);
    numbers.forEach((number) => {
      marks.forEach((mark) => {
        assert.ok(!isOverlapping(number, mark), `${where} ${number.label}`);
      });
    });
  });
});

test("the true place never stands out more than the one on display", () => {
  INK_THEMES.forEach((themeName) => {
    const { ground } = getTheme(themeName).semantic.color;
    const ink = getPaintedInkFromMarkup(
      draw({ frame: 150, input: DISPLACEMENT_INPUTS.default, themeName }),
    );
    const [source, display] = ["data-local-original", "data-public-position"]
      .map((name) => {
        return ink.filter((part) => {
          return part.data[name] !== undefined && part.color !== ground;
        });
      })
      .map((parts) => {
        return Math.max(
          ...parts.map(({ color: fill, opacity }) => {
            return getPaintedContrast({ fill, opacity, ground });
          }),
        );
      });
    assert.ok(source <= display + 0.01, `${themeName} ${source} ${display}`);
    assert.ok(source >= 1.4, `${themeName} can be seen`);
  });
});

test("two locations on one place on display keep a sign each", () => {
  paintThemes.forEach((themeName) => {
    const input = DISPLACEMENT_INPUTS.crowded;
    const ink = getPaintedInkFromMarkup(draw({ frame: 150, input, themeName }));
    const [first, second] = ["a", "b"].map((id) => {
      return getUnion(
        ink.filter(({ data }) => {
          return data["data-public-position"] === id;
        }),
      )!;
    });
    assert.ok(second.right - first.right >= 2, themeName);
  });
});
