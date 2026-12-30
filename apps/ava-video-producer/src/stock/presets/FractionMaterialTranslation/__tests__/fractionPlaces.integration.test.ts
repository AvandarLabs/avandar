import assert from "node:assert/strict";
import test from "node:test";
import {
  getArmCounts,
  getPeopleFromMarkup,
} from "../../../primitives/PersonGlyph/__tests__/getPeopleFromMarkup";
import { listFaintWords } from "../../GroupedValuePicker/__tests__/getWordContrastsFromMarkup";
import { getWordsFromMarkup } from "../../GroupedValuePicker/__tests__/listWordClashes";
import { INK_THEMES } from "../../GroupedValuePicker/__tests__/makeCardStage";
import {
  getDistance,
  getPaintedInkFromMarkup,
  getUnion,
  isInside,
  isOverlapping,
} from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import { getQuarterFrames } from "../../PrivateCaseConversation/__tests__/makePresetStage";
import {
  drawFraction,
  FRACTION_INPUT_NAMES,
  FRACTION_INPUTS,
  fractionStage,
  getInputWithFraction,
  getMarkedInk,
  getPaintThemesForInput,
  listCounters,
} from "./fractionStage";

const { getTheme, paintThemes } = fractionStage;
const { default: usual, changed, threeOfEight } = FRACTION_INPUTS;
const STAGE = { left: 0, top: 0, right: 960, bottom: 600 };

test("everything painted is on the stage", () => {
  FRACTION_INPUT_NAMES.forEach((name) => {
    getPaintThemesForInput(name).forEach((themeName) => {
      [14, 43, 97, 150].forEach((frame) => {
        const input = FRACTION_INPUTS[name];
        const markup = drawFraction({ frame, input, themeName });
        getPaintedInkFromMarkup(markup).forEach((box) => {
          assert.ok(isInside(box, STAGE), `${themeName} ${name} f${frame}`);
        });
      });
    });
  });
});

test("every learner has two arms, at rest and at work", () => {
  [2, 3, 8].forEach((denominator) => {
    const input = getInputWithFraction({ numerator: 1, denominator });
    getQuarterFrames({ from: 0, to: 120 })
      .filter((_frame, step) => {
        return step % 6 === 0;
      })
      .forEach((frame) => {
        const people = getPeopleFromMarkup(drawFraction({ frame, input }));
        const where = `1/${denominator} f${frame}`;
        assert.equal(people.length, 3, where);
        people.forEach((person) => {
          const { clear, apart } = getArmCounts(person);
          assert.deepEqual({ clear, apart }, { clear: 2, apart: 2 }, where);
        });
      });
  });
});

test("seven lines stay free between eight full parts", () => {
  ["classic", "thickest-lines", "thickest-hand-drawn"]
    .filter((themeName) => {
      return themeName === "classic" || paintThemes.includes(themeName);
    })
    .forEach((themeName) => {
      const markup = drawFraction({ frame: 150, input: changed, themeName });
      ["paper", "board"].forEach((value) => {
        const [lines, fills] = ["data-part-line", "data-part-fill"].map(
          (name) => {
            return getMarkedInk({ markup, name, value });
          },
        );
        assert.equal(lines.length, 7);
        assert.equal(fills.length, 8);
        lines.forEach((line, index) => {
          const middle = (line.left + line.right) / 2;
          const where = `${themeName} ${value} ${index}`;
          assert.ok(fills[index].right <= middle - 2, where);
          assert.ok(fills[index + 1].left >= middle + 2, where);
        });
      });
    });
});

test("counters never cover each other, for any number of them", () => {
  [2, 3, 4, 5, 6, 7, 8].forEach((denominator) => {
    const input = getInputWithFraction({ numerator: 1, denominator });
    ["classic", "thickest-lines"].forEach((themeName, themeIndex) => {
      getQuarterFrames({ from: 28, to: 58 })
        .filter((_frame, step) => {
          return step % (themeIndex === 0 ? 2 : 8) === 0;
        })
        .forEach((frame) => {
          const counters = listCounters({ frame, input, themeName });
          assert.equal(counters.length, denominator);
          counters.forEach((counter, index) => {
            counters.slice(index + 1).forEach((other) => {
              const [first, second] = [counter, other].map((box) => {
                return {
                  x: (box.left + box.right) / 2,
                  y: (box.top + box.bottom) / 2,
                  radius: (box.right - box.left) / 2,
                };
              });
              const gap =
                Math.hypot(first.x - second.x, first.y - second.y) -
                first.radius -
                second.radius;
              assert.ok(gap > 0, `${themeName} 1/${denominator} f${frame}`);
            });
          });
        });
    });
  });
});

test("nobody and no neighbor covers a material on any frame", () => {
  [usual, changed, threeOfEight].forEach((input) => {
    getQuarterFrames({ from: 0, to: 112 })
      .filter((_frame, step) => {
        return step % 4 === 0;
      })
      .forEach((frame) => {
        const markup = drawFraction({ frame, input });
        const materials = input.representations.map(({ id: value }) => {
          return getMarkedInk({ markup, name: "data-piece-owner", value });
        });
        const people = getMarkedInk({
          markup,
          name: "data-fraction-learner",
        }).filter(({ data }) => {
          return data["data-material-hand"] === undefined;
        });
        materials.forEach((material, index) => {
          materials.slice(index + 1).forEach((other) => {
            const gap = getDistance(getUnion(material)!, getUnion(other)!);
            assert.ok(gap >= 24, `f${frame}`);
          });
          people.forEach((person) => {
            const isCovered = material.some((part) => {
              return isOverlapping(person, part);
            });
            assert.ok(!isCovered, `f${frame}`);
          });
        });
      });
  });
});

test("every learner comes along to the shared table", () => {
  const getOffsets = (frame: number) => {
    const markup = drawFraction({ frame });
    return usual.representations.map(({ id: value }) => {
      const [person, material] = [
        getMarkedInk({ markup, name: "data-fraction-learner", value }).filter(
          ({ data }) => {
            return data["data-material-hand"] === undefined;
          },
        ),
        getMarkedInk({ markup, name: "data-piece-owner", value }),
      ].map((ink) => {
        return getUnion(ink)!;
      });
      return [person.left - material.left, person.top - material.top].map(
        (offset) => {
          return Math.round(offset * 1e3) / 1e3;
        },
      );
    });
  };
  const start = getOffsets(85);
  [86, 91.5, 97.25, 104, 109, 150].forEach((frame) => {
    assert.deepEqual(getOffsets(frame), start, `f${frame}`);
  });
});

test("the desks meet in one shared table and no material leaves its own", () => {
  paintThemes.forEach((themeName) => {
    const markup = drawFraction({ frame: 109, themeName });
    const tables = usual.representations.map(({ id: value }) => {
      return getUnion(getMarkedInk({ markup, name: "data-desk", value }))!;
    });
    tables.slice(1).forEach((table, index) => {
      const gap = table.left - tables[index].right;
      assert.ok(gap <= 1 && gap >= -8, `${themeName} ${gap}`);
    });
    usual.representations.forEach(({ id: value }, index) => {
      const material = getUnion(
        getMarkedInk({ markup, name: "data-piece-owner", value }),
      )!;
      assert.ok(material.left > tables[index].left);
      assert.ok(material.right < tables[index].right);
      assert.ok(material.bottom < tables[index].top);
    });
  });
});

test("a mark touches neither its part nor the table", () => {
  FRACTION_INPUT_NAMES.forEach((name) => {
    getPaintThemesForInput(name).forEach((themeName) => {
      const input = FRACTION_INPUTS[name];
      const markup = drawFraction({ frame: 150, input, themeName });
      input.representations.forEach(({ id: value }) => {
        const [marks, parts, table] = [
          "data-part-mark",
          "data-piece-owner",
          "data-desk",
        ].map((mark) => {
          return getUnion(getMarkedInk({ markup, name: mark, value }))!;
        });
        const where = `${themeName} ${name} ${value}`;
        assert.ok(marks.top - parts.bottom >= 2, where);
        assert.ok(table.top - marks.bottom >= 2, where);
      });
    });
  });
});

test("a name and an answer stand by their own material", () => {
  paintThemes.forEach((themeName) => {
    const markup = drawFraction({ frame: 150, themeName });
    const words = getWordsFromMarkup(markup);
    const answers = words.filter(({ label }) => {
      return label === "1 / 2";
    });
    usual.representations.forEach(({ id: value, materialLabel }) => {
      const table = getUnion(
        getMarkedInk({ markup, name: "data-desk", value }),
      )!;
      const name = words.find(({ label }) => {
        return label === materialLabel;
      })!;
      const where = `${themeName} ${value}`;
      const middle = (table.left + table.right) / 2;
      assert.ok(Math.abs((name.left + name.right) / 2 - middle) < 12, where);
      assert.ok(name.top - table.bottom < 24, where);
      const answer = answers.find((word) => {
        return Math.abs((word.left + word.right) / 2 - middle) < 12;
      });
      assert.ok(answer, where);
      assert.ok(answer.top - name.bottom < 24, where);
    });
  });
});

test("words can be read on what they stand on, in light themes too", () => {
  INK_THEMES.forEach((themeName) => {
    const { ground } = getTheme(themeName).semantic.color;
    [14, 97, 150].forEach((frame) => {
      const markup = drawFraction({ frame, themeName });
      const where = `${themeName} f${frame}`;
      assert.deepEqual(listFaintWords({ markup, ground }), [], where);
    });
  });
});
