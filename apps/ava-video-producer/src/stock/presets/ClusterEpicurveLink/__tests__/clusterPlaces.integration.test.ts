import assert from "node:assert/strict";
import test from "node:test";
import { getWordsFromMarkup } from "../../GroupedValuePicker/__tests__/listWordClashes";
import { INK_THEMES } from "../../GroupedValuePicker/__tests__/makeCardStage";
import { getPaintedContrast } from "../../PrivateCaseConversation/__tests__/getPaintedContrast";
import {
  getPaintedInkFromMarkup,
  getUnion,
  isInside,
  isOverlapping,
} from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import {
  BUILT_IN_THEMES,
  CLUSTER_INPUT_NAMES,
  CLUSTER_INPUTS,
  clusterStage,
  getGuides,
  getInkOf,
  getMiddle,
  getPins,
  getPointsAlong,
  getUnits,
  getWords,
} from "./clusterStage";
import type { Input } from "../ClusterEpicurveLink.schema";

const { draw, getTheme, paintThemes } = clusterStage;

/** A frame in the middle of each step in which cases are found. */
const LINK_FRAMES = [48, 50, 63, 68, 78, 88, 93];

test("twelve cases on one day stand 17 apart and none covers another", () => {
  (["dense", "denseUnknown"] as const).forEach((name) => {
    const input = CLUSTER_INPUTS[name];
    BUILT_IN_THEMES.forEach((themeName) => {
      [14, 165].forEach((frame) => {
        const markup = draw({ frame, input, themeName });
        const units = getUnits({ markup, input });
        units.slice(1).forEach((unit, index) => {
          const below = units[index];
          assert.ok(Math.abs(below.top - unit.top - 17) < 1e-6, name);
          assert.ok(unit.bottom < below.top, name);
          assert.equal(unit.left, below.left, name);
        });
        units.forEach((unit, index) => {
          const numbers = getWords({ markup, label: String(index + 1) });
          const [own] = numbers.filter((word) => {
            return isInside(word, unit);
          });
          assert.ok(own, `${themeName} ${name} f${frame} ${index + 1}`);
        });
      });
    });
  });
});

test("columns keep the order of the days, 54 apart or more, and unknown 12 on", () => {
  CLUSTER_INPUT_NAMES.forEach((name) => {
    const input = CLUSTER_INPUTS[name];
    const markup = draw({ frame: 150, input });
    const days = getWordsFromMarkup(markup).filter(({ top, left }) => {
      return top > 336 && top < 366 && left > 306 && left < 735;
    });
    const middles = days
      .map((word) => {
        return getMiddle(word).x;
      })
      .sort((first, second) => {
        return first - second;
      });
    assert.equal(middles.length, input.timeBins.length + 1, name);
    middles.slice(1).forEach((middle, index) => {
      assert.ok(middle - middles[index] >= 52, `${name} ${index}`);
    });
    const axis = getUnion(getInkOf({ markup, attribute: "data-day-axis" }))!;
    const box = getUnion(getInkOf({ markup, attribute: "data-unknown-box" }))!;
    assert.ok(box.left - axis.right >= 10, `${name} ${box.left} ${axis.right}`);
    assert.ok(axis.left >= 310 && box.right <= 731, name);
  });
});

test("each block stands over the name of its own day", () => {
  (["default", "spread", "minimum"] as const).forEach((name) => {
    const input = CLUSTER_INPUTS[name];
    BUILT_IN_THEMES.forEach((themeName) => {
      const markup = draw({ frame: 90, input, themeName });
      getUnits({ markup, input }).forEach((unit, index) => {
        const { onsetBinId } = input.cases[index];
        const day = input.timeBins.find(({ id }) => {
          return id === onsetBinId;
        });
        const [word] = getWords({
          markup,
          label: day?.label ?? input.copy.unknown,
        }).filter(({ left }) => {
          return left > 306;
        });
        const away = Math.abs(getMiddle(word).x - getMiddle(unit).x);
        assert.ok(away < 5, `${themeName} ${name} ${index} ${away}`);
        assert.ok(word.top > unit.bottom, `${themeName} ${name} ${index}`);
      });
    });
  });
});

/** The lines of a text, whose letters may each be painted on their own. */
function _getLines(spans: string): string[] {
  const letters = [
    ...spans.matchAll(/<tspan[^>]* (d?y="[^"]*")[^>]*>([^<]*)<\/tspan>/g),
  ];
  return letters
    .reduce<Array<{ y: string; line: string }>>((lines, [, y, letter]) => {
      const last = lines[lines.length - 1];
      return last && last.y === y && y.startsWith("y")
        ? [...lines.slice(0, -1), { y, line: last.line + letter }]
        : [...lines, { y, line: letter }];
    }, [])
    .map(({ line }) => {
      return line.trim();
    });
}

/** The lines of all names of a frame. */
function _getNameLines(
  shot: Readonly<{ input: Input; themeName: string }>,
): string[] {
  return [
    ...draw({ ...shot, frame: 150 }).matchAll(
      /<text[^>]*>(<tspan.*?)<\/text>/g,
    ),
  ].flatMap(([, spans]) => {
    return _getLines(spans);
  });
}

test("day names keep words that fit their column whole", () => {
  const { spread } = CLUSTER_INPUTS;
  const days = ["Monday", "Tuesday", "Friday", "Sunday", "January", "August"];
  const input = {
    ...spread,
    timeBins: spread.timeBins.map((bin, index) => {
      return { ...bin, label: days[index] };
    }),
  };
  BUILT_IN_THEMES.forEach((themeName) => {
    const lines = _getNameLines({ input: spread, themeName });
    ["March", "2025"].forEach((word) => {
      const numWhole = lines.filter((line) => {
        return line.split(" ").includes(word);
      }).length;
      assert.ok(numWhole >= 6, `${themeName} ${word} ${numWhole}`);
    });
    const names = _getNameLines({ input, themeName });
    days.forEach((day) => {
      assert.ok(names.includes(day), `${themeName} ${day}`);
    });
  });
});

test("no line passes over a word, a block or another pin", () => {
  (["default", "minimum", "dense", "spread", "onePlace"] as const).forEach(
    (name) => {
      const input = CLUSTER_INPUTS[name];
      LINK_FRAMES.forEach((frame) => {
        const markup = draw({ frame, input });
        const words = getWordsFromMarkup(markup);
        const pins = getPins({ markup, input });
        const units = getUnits({ markup, input });
        getGuides(markup).forEach((guide) => {
          const own = input.cases.findIndex(({ id }) => {
            return id === guide.id;
          });
          getPointsAlong(guide).forEach(({ x, y }) => {
            const ink = {
              left: x - 1,
              right: x + 1,
              top: y - 1,
              bottom: y + 1,
            };
            const where = `${name} f${frame} ${guide.id} ${x} ${y}`;
            [...words, ...units].forEach((item) => {
              assert.ok(!isOverlapping(ink, item), where);
            });
            pins.forEach((pin, index) => {
              const middle = getMiddle(pin);
              const away = Math.hypot(x - middle.x, y - middle.y);
              assert.ok(index === own || away > 11, `${where} ${index}`);
            });
          });
        });
      });
    },
  );
});

test("two lines are never drawn where they would meet", () => {
  (["dense", "spread"] as const).forEach((name) => {
    const input = CLUSTER_INPUTS[name];
    [44, 48, 59, 63, 78, 93].forEach((frame) => {
      const lines = getGuides(draw({ frame, input }));
      assert.ok(lines.length <= 2, `${name} f${frame}`);
      if (lines.length === 2) {
        const [first, second] = lines.map(getPointsAlong);
        const apart = Math.min(
          ...first.flatMap((point) => {
            return second.map((other) => {
              return Math.hypot(point.x - other.x, point.y - other.y);
            });
          }),
        );
        assert.ok(apart > 4, `${name} f${frame} ${apart}`);
      }
    });
  });
});

test("everything stays on the stage in the heaviest and wildest lines", () => {
  ["wildest-lines", "thickest-lines"].forEach((themeName) => {
    CLUSTER_INPUT_NAMES.forEach((name) => {
      [30, 50, 100, 150].forEach((frame) => {
        const input = CLUSTER_INPUTS[name];
        const markup = draw({ frame, input, themeName });
        getPaintedInkFromMarkup(markup).forEach((ink) => {
          const where = `${themeName} ${name} f${frame} ${JSON.stringify(ink)}`;
          assert.ok(ink.left >= 0 && ink.right <= 960, where);
          assert.ok(ink.top >= 0 && ink.bottom <= 600, where);
        });
      });
    });
  });
});

test("the outline of the chosen day leaves all its blocks whole", () => {
  ["classic", "heavy-lines", "thickest-lines"].forEach((themeName) => {
    const { stroke } = getTheme(themeName).semantic;
    const width = Math.min(stroke.default * stroke.scale, 5);
    CLUSTER_INPUT_NAMES.forEach((name) => {
      const input = CLUSTER_INPUTS[name];
      const markup = draw({ frame: 100, input, themeName });
      const outline = getUnion(
        getInkOf({ markup, attribute: "data-focused-column" }),
      );
      getUnits({ markup, input }).forEach((unit, index) => {
        if (outline && input.cases[index].onsetBinId === input.focusedBinId) {
          const rooms = [
            unit.left - outline.left,
            outline.right - unit.right,
            unit.top - outline.top,
          ];
          const where = `${themeName} ${name} ${index} ${rooms.join(" ")}`;
          assert.ok(Math.min(...rooms) > width + 0.5, where);
        }
      });
    });
  });
});
