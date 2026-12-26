import assert from "node:assert/strict";
import test from "node:test";
import {
  getPaintedInkFromMarkup,
  getUnion,
  isOverlapping,
  type Box,
} from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import {
  BUILT_IN_THEMES,
  getBoxes,
  getBoxesFromMarkup,
  getInkOf,
  getTexts,
  SHELTER_INPUT_NAMES,
  SHELTER_INPUTS,
  shelterStage,
} from "./shelterStage";

const { draw, paintThemes } = shelterStage;
/** The ruler of a floor that is slept on everywhere. */
const FULL = 360;

function _getWidth({ left, right }: Box): number {
  return right - left;
}

test("the ruler is as long as the usable share of the gross area", () => {
  SHELTER_INPUT_NAMES.forEach((name) => {
    const input = SHELTER_INPUTS[name];
    const numSleeping = input.floorTiles.filter(({ role }) => {
      return role === "sleeping";
    }).length;
    const share = (FULL * numSleeping) / input.floorTiles.length;
    [69, 165].forEach((frame) => {
      const inks = getInkOf({
        markup: draw({ frame, input }),
        attribute: "data-area-ruler",
      });
      const box = getUnion(inks);
      const where = `${name} f${frame}`;
      if (numSleeping === 0) {
        assert.equal(box, undefined, where);
      } else {
        // The line around it adds its own width. A rest that is thinner than
        // its line is drawn as thick as the line, which adds a little more.
        assert.ok(Math.abs(_getWidth(box!) - 1 - share) < 2.1, where);
      }
    });
  });
});

test("without a usable area nothing is painted under the plan", () => {
  (["zeroUsable", "minimum"] as const).forEach((name) => {
    const input = SHELTER_INPUTS[name];
    paintThemes.forEach((themeName) => {
      [55, 69, 85, 103, 165].forEach((frame) => {
        const markup = draw({ frame, input, themeName });
        const under = getPaintedInkFromMarkup(markup).filter(
          ({ left, top }) => {
            return left < 440 && top > 340;
          },
        );
        const where = `${name} ${themeName} f${frame}`;
        assert.deepEqual(under, [], where);
        // Only the usable area itself is told there.
        const words = getTexts(markup).filter(({ left, top }) => {
          return left < 440 && top > 330;
        });
        assert.deepEqual(
          words.map(({ label }) => {
            return label;
          }),
          frame < 69 ? [] : ["0", input.copy.usable, input.copy.areaUnit],
          where,
        );
      });
    });
  });
});

test("a ruler with room has one box for each place, all equally wide", () => {
  const expected = { default: 6, withRest: 2, changed: 33, longFigures: 12 };
  (Object.keys(expected) as Array<keyof typeof expected>).forEach((name) => {
    const input = SHELTER_INPUTS[name];
    BUILT_IN_THEMES.forEach((themeName) => {
      const boxes = [
        ...getBoxes({
          frame: 165,
          input,
          themeName,
          attribute: "data-place",
        }).values(),
      ];
      const where = `${name} ${themeName}`;
      assert.equal(boxes.length, expected[name], where);
      boxes.forEach((box, index) => {
        const rightNeighbor = boxes[index + 1];
        assert.ok(Math.abs(_getWidth(box) - _getWidth(boxes[0])) < 1e-6, where);
        assert.ok(!rightNeighbor || rightNeighbor.left > box.left, where);
      });
    });
  });
  const [first] = getBoxes({
    frame: 165,
    input: SHELTER_INPUTS.withRest,
    attribute: "data-place",
  }).values();
  // 5 of 24 square metres, and the line around it.
  assert.ok(Math.abs(_getWidth(first) - 1 - (FULL * 5) / 24) < 1e-6);
});

test("places too narrow for their lines become one piece with their number", () => {
  (["dense", "maxPlaces", "narrowRuler"] as const).forEach((name) => {
    const input = SHELTER_INPUTS[name];
    paintThemes.forEach((themeName) => {
      const markup = draw({ frame: 165, input, themeName });
      const where = `${name} ${themeName}`;
      const [pieces, places] = ["data-used-piece", "data-place"].map(
        (attribute) => {
          return getBoxesFromMarkup({ markup, attribute });
        },
      );
      assert.equal(pieces.size, 1, where);
      assert.equal(places.size, 0, where);
      const [[number, piece]] = [...pieces];
      const words = getTexts(markup).filter(({ label, left }) => {
        return label === number && left < 440;
      });
      assert.equal(words.length, 1, where);
      const [word] = words;
      assert.ok(word.fontSize >= 12, where);
      assert.ok(
        word.left > piece.left &&
          word.right < piece.right &&
          word.top > piece.top &&
          word.bottom < piece.bottom,
        `${where} ${JSON.stringify([word, piece])}`,
      );
    });
  });
});

test("a heavier line needs wider places before each gets a box of its own", () => {
  const input = SHELTER_INPUTS.changed;
  const countAt = (themeName: string): number => {
    return getBoxes({ frame: 165, input, themeName, attribute: "data-place" })
      .size;
  };
  assert.equal(countAt("classic"), 33);
  assert.equal(countAt("heavy-lines"), 0);
  // 20 places of 9 units have room for lines of 1, but not for lines of 5.
  const wider = { ...SHELTER_INPUTS.default, illustrativeAreaPerPlace: 0.6 };
  const [thin, thick] = ["classic", "thickest-lines"].map((themeName) => {
    return getBoxes({
      ...{ frame: 165, input: wider, themeName },
      attribute: "data-place",
    }).size;
  });
  assert.deepEqual([thin, thick], [20, 0]);
});

test("the rest is a quiet piece at the end with its exact size under it", () => {
  const expected: Partial<Record<keyof typeof SHELTER_INPUTS, string>> = {
    withRest: "2 square metres",
    onlyRest: "1.25 square metres",
    narrowRuler: "0.11 square metres",
    longFigures: "0.12 square metres",
    default: undefined,
    changed: undefined,
    maxPlaces: undefined,
    zeroUsable: undefined,
  };
  Object.entries(expected).forEach(([name, label]) => {
    const input = SHELTER_INPUTS[name as keyof typeof SHELTER_INPUTS];
    paintThemes.forEach((themeName) => {
      const markup = draw({ frame: 165, input, themeName });
      const where = `${name} ${themeName}`;
      const pieces = getBoxesFromMarkup({
        markup,
        attribute: "data-rest-piece",
      });
      const words = getTexts(markup).filter((text) => {
        return text.label.endsWith(" square metres");
      });
      assert.equal(pieces.size, label ? 1 : 0, where);
      assert.deepEqual(
        words.map((word) => {
          return word.label;
        }),
        label ? [label] : [],
        where,
      );
      if (label) {
        const [piece] = pieces.values();
        assert.ok(_getWidth(piece) >= 1, where);
        assert.ok(words[0].top > piece.bottom, where);
        assert.ok(words[0].top - piece.bottom < 24, where);
      }
    });
  });
});

test("nothing is painted off the stage in any theme", () => {
  paintThemes.forEach((themeName) => {
    (["default", "maxPlaces", "widest", "withRest"] as const).forEach(
      (name) => {
        [14, 55, 85, 165].forEach((frame) => {
          const input = SHELTER_INPUTS[name];
          const box = getUnion(
            getPaintedInkFromMarkup(draw({ frame, input, themeName })),
          )!;
          const where = `${name} ${themeName} f${frame} ${JSON.stringify(box)}`;
          assert.ok(box.left >= 0 && box.top >= 0, where);
          assert.ok(box.right <= 960 && box.bottom <= 600, where);
        });
      },
    );
  });
});

test("the number beyond and the spare number each have a box of their own", () => {
  const { copy } = SHELTER_INPUTS.default;
  paintThemes.forEach((themeName) => {
    const markup = draw({
      ...{ frame: 165, input: SHELTER_INPUTS.default, themeName },
    });
    const boxes = getBoxesFromMarkup({
      markup,
      attribute: "data-result-box",
    });
    const texts = getTexts(markup);
    assert.deepEqual([...boxes.keys()], ["shortfall", "spare"], themeName);
    const [first, second] = [...boxes.values()];
    assert.ok(!isOverlapping(first, second), themeName);
    (["shortfall", "spare"] as const).forEach((field) => {
      const box = boxes.get(field)!;
      const inside = texts.filter((text) => {
        return isOverlapping(text, box);
      });
      const labels = inside.map(({ label }) => {
        return label;
      });
      const figure = field === "shortfall" ? "2" : "0";
      assert.deepEqual(labels.sort(), [figure, copy[field]].sort(), themeName);
      inside.forEach((text) => {
        assert.ok(
          text.left > box.left &&
            text.right < box.right &&
            text.top > box.top &&
            text.bottom < box.bottom,
          `${themeName} ${field} ${JSON.stringify([text, box])}`,
        );
      });
    });
  });
});
