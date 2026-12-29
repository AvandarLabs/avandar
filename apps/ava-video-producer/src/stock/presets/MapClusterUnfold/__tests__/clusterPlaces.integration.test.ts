import assert from "node:assert/strict";
import test from "node:test";
import { prop } from "@avandar/utils";
import {
  getMarkupWithoutHandDrawnLines,
  listStruckWords,
} from "../../../../../tests/helpers/listStruckWords";
import { listFaintWords } from "../../GroupedValuePicker/__tests__/getWordContrastsFromMarkup";
import {
  getWordsFromMarkup,
  listWordClashes,
  type Word,
} from "../../GroupedValuePicker/__tests__/listWordClashes";
import { INK_THEMES } from "../../GroupedValuePicker/__tests__/makeCardStage";
import { getPaintedContrast } from "../../PrivateCaseConversation/__tests__/getPaintedContrast";
import {
  getPaintedInkFromMarkup,
  isInside,
  isOverlapping,
  type Box,
} from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import { getQuarterFrames } from "../../PrivateCaseConversation/__tests__/makePresetStage";
import { inputSchema, type Input } from "../MapClusterUnfold.schema";
import {
  CLUSTER_INPUT_NAMES,
  CLUSTER_INPUTS,
  clusterStage,
} from "./clusterStage";

const { draw, getTheme, paintThemes } = clusterStage;
/** A studio font this large is refused for a count that may change. */
const REFUSED = {
  name: "dense",
  themeName: "inter-studio-type-40-spaced-0.24",
};
const MAP: Box = { left: 48, top: 140, right: 528, bottom: 500 };

type Circle = { x: number; y: number; radius: number; index: number };

/** The filled circles of a frame in the order they are painted. */
function _getCircles(markup: string): Circle[] {
  return [...markup.matchAll(/<circle [^>]*>/g)].flatMap((match) => {
    const [tag] = match;
    const read = (name: string): number => {
      return Number(tag.match(new RegExp(` ${name}="([^"]*)"`))![1]);
    };
    return tag.includes('fill="none"')
      ? []
      : [
          {
            x: read("cx"),
            y: read("cy"),
            radius: read("r"),
            index: match.index,
          },
        ];
  });
}

function _getGap({ word, circle }: Readonly<{ word: Box; circle: Circle }>) {
  const { x, y, radius } = circle;
  const distance = Math.hypot(
    Math.max(0, word.left - x, x - word.right),
    Math.max(0, word.top - y, y - word.bottom),
  );
  return distance - radius;
}

function _getReach({ word, circle }: Readonly<{ word: Box; circle: Circle }>) {
  const { x, y } = circle;
  return Math.hypot(
    Math.max(x - word.left, word.right - x),
    Math.max(y - word.top, word.bottom - y),
  );
}

/** The words on the map that are not whole in one circle or free of all. */
function _listCutNumbers(markup: string): string[] {
  const circles = _getCircles(markup);
  const texts = [...markup.matchAll(/<text /g)].map(prop("index"));
  return getWordsFromMarkup(markup).flatMap((word: Word, wordIndex) => {
    const near = circles.filter((circle) => {
      return _getGap({ word, circle }) < 0;
    });
    // Circles painted after a word would cover it.
    const over = near.filter(({ index }) => {
      return index > texts[wordIndex];
    });
    const last = near.filter(({ index }) => {
      return index < texts[wordIndex];
    });
    const own = last.at(-1);
    const isWhole =
      !own || _getReach({ word, circle: own }) <= own.radius + 0.5;
    return over.length === 0 && isWhole ? [] : [word.label];
  });
}

/** The middle of a group may stand as close to the edge as this. */
function _clamp(share: number): number {
  return Math.min(90, Math.max(10, share));
}

const LEADER =
  /<line x1="(\S+)" y1="(\S+)" x2="(\S+)" y2="(\S+)"[^>]* stroke-width="(\S+)"[^>]*><\/line>/g;
/** A hand-drawn ring at a true place. Counts and points are painted over it. */
const DRAWN_ORIGIN =
  /<g data-origin="[^"]*"><g><g data-rough-shape.*?<\/g><\/g><\/g>/g;

/** The words that a line from a mark to its number runs through. */
function _listCrossedWords(markup: string): string[] {
  const parts = [...markup.matchAll(LEADER)].flatMap(([, ...ends]) => {
    const [fromX, fromY, toX, toY, width] = ends.map(Number);
    const reach = width / 2;
    return Array.from({ length: 41 }, (_, part) => {
      const [x, y] = [
        fromX + ((toX - fromX) * part) / 40,
        fromY + ((toY - fromY) * part) / 40,
      ];
      return {
        left: x - reach,
        right: x + reach,
        top: y - reach,
        bottom: y + reach,
      };
    });
  });
  return getWordsFromMarkup(markup).flatMap((word) => {
    const isCrossed = parts.some((part) => {
      return isOverlapping(part, word);
    });
    return isCrossed ? [word.label] : [];
  });
}

CLUSTER_INPUT_NAMES.forEach((name) => {
  test(`no words run into words, marks or the edge: ${name}`, () => {
    const input = CLUSTER_INPUTS[name];
    paintThemes.forEach((themeName) => {
      if (name === REFUSED.name && themeName === REFUSED.themeName) {
        assert.throws(() => {
          draw({ frame: 60, input, themeName });
        }, /locations\.stationary\.0/u);
        return;
      }
      [44, 62, 90, 120].forEach((frame) => {
        const where = `${themeName} f${frame}`;
        const markup = draw({ frame, input, themeName });
        // Circles are read as circles below. Their boxes say too much.
        const straight = getMarkupWithoutHandDrawnLines(markup)
          .replaceAll(/<circle [^>]*><\/circle>/g, "")
          .replaceAll(LEADER, "");
        const above = markup.replaceAll(DRAWN_ORIGIN, "");
        assert.deepEqual(listStruckWords(above), [], where);
        assert.deepEqual(_listCrossedWords(markup), [], where);
        const words = getWordsFromMarkup(markup);
        assert.deepEqual(listWordClashes({ markup: straight }), [], where);
        words.forEach((word) => {
          const onMap = isOverlapping(word, MAP);
          assert.ok(!onMap || isInside(word, MAP), `${where} ${word.label}`);
        });
        assert.deepEqual(_listCutNumbers(markup), [], where);
      });
    });
  });
});

test("a number is whole or gone on every quarter frame of both ways", () => {
  CLUSTER_INPUT_NAMES.forEach((name) => {
    const input = CLUSTER_INPUTS[name];
    [...getQuarterFrames({ from: 44, to: 79 })]
      .concat(getQuarterFrames({ from: 103, to: 138 }))
      .forEach((frame) => {
        const markup = draw({ frame, input });
        assert.deepEqual(_listCutNumbers(markup), [], `${name} f${frame}`);
      });
  });
});

test("every point can be told apart wherever points may stand", () => {
  let seed = 11;
  const getRandom = (): number => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  for (let run = 0; run < 150; run += 1) {
    const spread = 4 + getRandom() * 60;
    const [left, top] = [5 + getRandom() * (90 - spread), 5 + getRandom() * 25];
    const getPlace = () => {
      return {
        x: left + getRandom() * spread,
        y: top + getRandom() * spread,
      };
    };
    const input: Input = inputSchema.parse({
      ...CLUSTER_INPUTS.default,
      points: Array.from({ length: 8 }, (_, index) => {
        const clusterId = String(index % 3);
        return { id: String(index), label: "P", clusterId, ...getPlace() };
      }),
      clusters: ["0", "1", "2"].map((id) => {
        const { x, y } = getPlace();
        return { id, label: "G", x: _clamp(x), y: _clamp(y) };
      }),
    });
    [44, 90].forEach((frame) => {
      const markup = draw({ frame, input });
      const where = JSON.stringify(input);
      assert.deepEqual(_listCutNumbers(markup), [], where);
      assert.deepEqual(_listCrossedWords(markup), [], where);
      const words = getWordsFromMarkup(markup).filter((word) => {
        return isOverlapping(word, MAP);
      });
      const shown = words.filter(({ label }) => {
        return frame === 44 ? /^[1-8]$/.test(label) : label.includes(", ");
      });
      // Eight numbers apart, and the members of three groups together.
      assert.equal(shown.length, frame === 44 ? 8 : 3, where);
      words.forEach((word, index) => {
        assert.ok(isInside(word, MAP), where);
        words.slice(index + 1).forEach((other) => {
          assert.ok(!isOverlapping(word, other), where);
        });
      });
    });
  }
});

test("every word is readable on what is under it", () => {
  INK_THEMES.forEach((themeName) => {
    const { ground } = getTheme(themeName).semantic.color;
    CLUSTER_INPUT_NAMES.forEach((name) => {
      const input = CLUSTER_INPUTS[name];
      [44, 90].forEach((frame) => {
        const markup = draw({ frame, input, themeName });
        const where = `${themeName} ${name} f${frame}`;
        // The helper knows rects only, so each circle becomes its own square.
        const squares = markup.replaceAll(/<circle ([^>]*)>/g, (tag) => {
          const read = (attribute: string): string => {
            return tag.match(new RegExp(` ${attribute}="([^"]*)"`))![1];
          };
          const [x, y, r] = ["cx", "cy", "r"].map((attribute) => {
            return Number(read(attribute));
          });
          const reach = r * 0.7;
          const size = `width="${2 * reach}" height="${2 * reach}"`;
          return `<rect x="${x - reach}" y="${y - reach}" ${size} fill="${read("fill")}">`;
        });
        const closed = squares.replaceAll("</circle>", "</rect>");
        assert.deepEqual(listFaintWords({ markup: closed, ground }), [], where);
      });
    });
  });
});

test("a true place is never stronger than a point", () => {
  INK_THEMES.forEach((themeName) => {
    const { ground, surface } = getTheme(themeName).semantic.color;
    const inks = getPaintedInkFromMarkup(
      draw({ frame: 60, input: CLUSTER_INPUTS.default, themeName }),
    );
    const getStrength = (name: string): number => {
      const { color, opacity } = inks.find(({ data }) => {
        return data[name] !== undefined;
      })!;
      return getPaintedContrast({
        fill: color,
        opacity,
        ground: surface.length > 7 ? ground : surface,
      });
    };
    const origin = getStrength("data-origin");
    assert.ok(origin <= getStrength("data-point"), themeName);
    assert.ok(origin > 1.05, `${themeName} ${origin}`);
  });
});

test("everything stays on the stage in the wildest lines", () => {
  ["wildest-lines", "thickest-lines"].forEach((themeName) => {
    CLUSTER_INPUT_NAMES.forEach((name) => {
      [44, 62, 90].forEach((frame) => {
        const markup = draw({ frame, input: CLUSTER_INPUTS[name], themeName });
        getPaintedInkFromMarkup(markup).forEach((ink) => {
          const where = `${themeName} ${name} ${JSON.stringify(ink)}`;
          assert.ok(ink.left >= 0 && ink.right <= 960, where);
          assert.ok(ink.top >= 0 && ink.bottom <= 600, where);
        });
      });
    });
  });
});
