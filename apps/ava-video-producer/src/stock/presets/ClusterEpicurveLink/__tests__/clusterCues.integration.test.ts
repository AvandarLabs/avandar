import assert from "node:assert/strict";
import test from "node:test";
import { propEq } from "@avandar/utils";
import { getDrawnStockPaintFromMarkup } from "../../../../../tests/helpers/getDrawnStockPaintFromMarkup/getDrawnStockPaintFromMarkup";
import { getWordsFromMarkup } from "../../GroupedValuePicker/__tests__/listWordClashes";
import {
  getUnion,
  isInside,
} from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import { getQuarterFrames } from "../../PrivateCaseConversation/__tests__/makePresetStage";
import {
  CLUSTER_INPUT_NAMES,
  CLUSTER_INPUTS,
  clusterStage,
  getGuides,
  getInkOf,
  getMiddle,
  getPins,
  getUnits,
  getWords,
} from "./clusterStage";
import type { Input } from "../ClusterEpicurveLink.schema";

const { draw, timingThemes } = clusterStage;

/** The frame each investigated case is found on, by how many there are. */
const CUES: Record<number, number[]> = {
  1: [40],
  3: [40, 60, 80],
  8: [40, 40, 55, 55, 70, 70, 85, 85],
};

type Link = { index: number; cue: number; end: number };

/** Which case answers on which frame, in the order of the cases. */
function _getLinks(input: Input): Link[] {
  const cues = CUES[input.investigationCaseIds.length];
  const step = cues.length > 6 ? 15 : 20;
  return input.cases
    .flatMap(({ id }, index) => {
      return input.investigationCaseIds.includes(id) ? [index] : [];
    })
    .map((index, order) => {
      return { index, cue: cues[order], end: cues[order] + step };
    });
}

test("a case has one pin, one block and one row, and nothing of it moves", () => {
  CLUSTER_INPUT_NAMES.forEach((name) => {
    const input = CLUSTER_INPUTS[name];
    const rest = draw({ frame: 150, input });
    const [pins, units] = [getPins, getUnits].map((getMarks) => {
      return getMarks({ markup: rest, input }).map(getMiddle);
    });
    const frames =
      name === "default"
        ? getQuarterFrames({ from: 0, to: 119 })
        : [0, 12, 39, 47, 58, 77, 92, 110];
    frames.forEach((frame) => {
      const markup = draw({ frame, input });
      const where = `${name} f${frame}`;
      assert.deepEqual(getPins({ markup, input }).map(getMiddle), pins, where);
      assert.deepEqual(
        getUnits({ markup, input }).map(getMiddle),
        units,
        where,
      );
      input.cases.forEach((_, index) => {
        const numbers = getWords({ markup, label: String(index + 1) });
        assert.equal(numbers.length, 3, `${where} number ${index + 1}`);
      });
    });
  });
});

test("no total is told before f120, and both are told whole on it", () => {
  timingThemes.forEach((themeName) => {
    const { copy } = CLUSTER_INPUTS.default;
    const texts = [copy.selected, copy.total, copy.unit];
    [0, 14, 38, 60, 99, 112, 119.75].forEach((frame) => {
      const markup = draw({ frame, themeName });
      texts.forEach((label) => {
        const where = `${themeName} f${frame} ${label}`;
        assert.deepEqual(getWords({ markup, label }), [], where);
      });
    });
    [120, 150].forEach((frame) => {
      const markup = draw({ frame, themeName });
      const [group] = getWords({ markup, label: copy.selected });
      const [all] = getWords({ markup, label: copy.total });
      const units = getWords({ markup, label: copy.unit });
      assert.equal(units.length, 2, `${themeName} f${frame}`);
      [
        { words: group, unit: units[0], figure: "3" },
        { words: all, unit: units[1], figure: "5" },
      ].forEach(({ words, unit, figure }) => {
        const where = `${themeName} f${frame} ${figure}`;
        const own = getWords({ markup, label: figure }).filter((word) => {
          return word.top > words.bottom && word.right < unit.left;
        });
        const nearest = own[own.length - 1];
        assert.ok(nearest, where);
        assert.ok(nearest.top - words.bottom < 14, where);
        assert.ok(unit.left - nearest.right < 14, where);
        assert.ok(Math.abs(nearest.bottom - unit.bottom) < 6, where);
      });
    });
  });
});

type Look = { name: keyof typeof CLUSTER_INPUTS; themeName: string };

/** The colors of all pins, and those of all blocks. */
function _getColors({
  frame,
  name,
  themeName,
}: Readonly<Look & Readonly<{ frame: number }>>): string[][] {
  const input = CLUSTER_INPUTS[name];
  const markup = draw({ frame, input, themeName });
  return [getPins, getUnits].map((getMarks) => {
    return getMarks({ markup, input }).map(({ color, opacity }) => {
      assert.equal(opacity, 1, `${themeName} f${frame}`);
      return color;
    });
  });
}

/** How far a color has turned from one to another, from 0 to 1. */
function _getTurn({
  color,
  from,
  to,
}: Readonly<{ color: string; from: string; to: string }>): number {
  const [now, first, last] = [color, from, to].map((hex) => {
    return (hex.slice(1).match(/../g) ?? []).map((pair) => {
      return Number.parseInt(pair, 16);
    });
  });
  const getWay = (channels: readonly number[]): number => {
    return Math.hypot(
      ...channels.map((channel, index) => {
        return channel - first[index];
      }),
    );
  };
  return getWay(now) / getWay(last);
}

function _assertLitOnCue(look: Readonly<Look>): void {
  const quiet = _getColors({ ...look, frame: 12 });
  const lit = _getColors({ ...look, frame: 150 });
  const links = _getLinks(CLUSTER_INPUTS[look.name]);
  const cues = new Set(
    links.map(({ cue }) => {
      return cue;
    }),
  );
  const frames = [...cues].flatMap((cue) => {
    return [cue - 0.25, cue, cue + 8];
  });
  [38, ...frames, 100].forEach((frame) => {
    _getColors({ ...look, frame }).forEach((colors, side) => {
      colors.forEach((color, index) => {
        const link = links.find(propEq("index", index));
        const isFound = link !== undefined && frame >= link.cue;
        const where = `${look.themeName} ${look.name} f${frame} ${side} ${index}`;
        assert.equal(color !== quiet[side][index], isFound, where);
        if (link && frame >= link.cue + 8) {
          assert.equal(color, lit[side][index], where);
        }
        if (link && isFound) {
          const [from, to] = [quiet, lit].map((marks) => {
            return marks[side][index];
          });
          assert.ok(_getTurn({ color, from, to }) > 0.5, where);
        }
      });
    });
  });
  quiet.forEach((colors) => {
    assert.equal(new Set(colors).size, 1, `${look.themeName} ${look.name}`);
  });
}

test("every pin and block is quiet until its case is found, then stays lit", () => {
  timingThemes.forEach((themeName) => {
    (["default", "spread", "dense"] as const).forEach((name) => {
      _assertLitOnCue({ name, themeName });
    });
  });
});

test("a line joins a pin to its own block, only while its case is told", () => {
  timingThemes.forEach((themeName) => {
    const input = CLUSTER_INPUTS.default;
    const links = _getLinks(input);
    [0, 24, 39.75, 99.75, 100, 150].forEach((frame) => {
      const lines = getInkOf({
        markup: draw({ frame, input, themeName }),
        attribute: "data-identity-guide",
      });
      assert.deepEqual(lines, [], `${themeName} f${frame}`);
    });
    links.forEach(({ index, cue, end }) => {
      const { id } = input.cases[index];
      [cue, cue + 4, cue + 9, cue + 12].forEach((frame) => {
        const markup = draw({ frame, input, themeName });
        const ids = getInkOf({ markup, attribute: "data-identity-guide" }).map(
          ({ data }) => {
            return data["data-identity-guide"];
          },
        );
        assert.deepEqual([...new Set(ids)], [id], `${themeName} f${frame}`);
      });
      const gone = getInkOf({
        markup: draw({ frame: end - 0.5, input, themeName }),
        attribute: "data-identity-guide",
      });
      assert.deepEqual(gone, [], `${themeName} ${id}`);
    });
  });
});

test("a whole line starts at its pin and ends at its block", () => {
  (["default", "spread"] as const).forEach((name) => {
    const input = CLUSTER_INPUTS[name];
    let numLines = 0;
    _getLinks(input).forEach(({ index, cue }) => {
      const markup = draw({ frame: cue + 9, input });
      const pin = getPins({ markup, input })[index];
      const unit = getUnits({ markup, input })[index];
      const line = getGuides(markup).find(({ id }) => {
        return id === input.cases[index].id;
      });
      if (line) {
        numLines += 1;
        const [start] = line.points;
        const end = line.points[line.points.length - 1];
        const middle = getMiddle(pin);
        const away = Math.hypot(start.x - middle.x, start.y - middle.y);
        assert.ok(away >= 9 && away < 14, `${name} ${index} ${away}`);
        assert.ok(end.y > unit.top && end.y < unit.bottom, `${name} ${index}`);
        assert.ok(unit.left - end.x >= 0 && unit.left - end.x < 4);
      }
    });
    assert.ok(numLines >= (name === "default" ? 3 : 4), `${name} ${numLines}`);
  });
});

test("without guides every pair still answers, and no line is drawn", () => {
  const input = { ...CLUSTER_INPUTS.default, showIdentityGuides: false };
  const quiet = getUnits({ markup: draw({ frame: 12, input }), input });
  getQuarterFrames({ from: 38, to: 101 }).forEach((frame) => {
    const markup = draw({ frame, input });
    const lines = getInkOf({ markup, attribute: "data-identity-guide" });
    assert.deepEqual(lines, [], `f${frame}`);
  });
  const lit = getUnits({ markup: draw({ frame: 100, input }), input });
  assert.deepEqual(
    lit.map(({ color }, index) => {
      return color !== quiet[index].color;
    }),
    [true, true, true, false, false],
  );
});

test("days carry their names, never a number", () => {
  const input = CLUSTER_INPUTS.default;
  [12, 60, 150].forEach((frame) => {
    const markup = draw({ frame, input });
    const units = getUnits({ markup, input });
    const pins = getPins({ markup, input });
    const loose = getWordsFromMarkup(markup).filter((word) => {
      const isOnCase = [...units, ...pins].some((mark) => {
        return isInside(word, mark);
      });
      return /^[\d?]+$/.test(word.label) && !isOnCase && word.left < 740;
    });
    // From f120 on, the two totals are the only other figures.
    assert.deepEqual(
      loose.map(({ label }) => {
        return label;
      }),
      frame < 120 ? [] : ["3", "5"],
      `f${frame}`,
    );
  });
});

test("everything stands from f120 until the graphic fades", () => {
  timingThemes.forEach((themeName) => {
    CLUSTER_INPUT_NAMES.forEach((name) => {
      const input = CLUSTER_INPUTS[name];
      const rest = draw({ frame: 150, input, themeName });
      [120, 135, 149.5, 168].forEach((frame) => {
        assert.equal(
          draw({ frame, input, themeName }),
          rest,
          `${themeName} ${name} f${frame}`,
        );
      });
    });
  });
});

test("every word is painted whole on every frame it is on", () => {
  timingThemes.forEach((themeName) => {
    [12, 14, 24, 38, 40, 47, 60, 80, 99, 100, 119, 120, 165].forEach(
      (frame) => {
        const markup = draw({ frame, themeName });
        getDrawnStockPaintFromMarkup(markup).texts.forEach(
          ({ label, lines }) => {
            lines.forEach(({ opacity = 1, fillOpacity = 1 }) => {
              const where = `${themeName} f${frame} ${label}`;
              assert.ok(opacity * fillOpacity >= 0.9, where);
            });
          },
        );
      },
    );
  });
});
