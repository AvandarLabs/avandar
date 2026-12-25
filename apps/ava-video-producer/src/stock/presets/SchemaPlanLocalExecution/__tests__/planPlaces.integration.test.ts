import assert from "node:assert/strict";
import test from "node:test";
import { toRgba } from "@mantine/core";
import { getDrawnStockPaintFromMarkup } from "../../../../../tests/helpers/getDrawnStockPaintFromMarkup/getDrawnStockPaintFromMarkup";
import { listFaintWords } from "../../GroupedValuePicker/__tests__/getWordContrastsFromMarkup";
import {
  getWordsFromMarkup,
  listWordClashes,
} from "../../GroupedValuePicker/__tests__/listWordClashes";
import { INK_THEMES } from "../../GroupedValuePicker/__tests__/makeCardStage";
import {
  getOverlap,
  getPaintedInkFromMarkup,
  getUnion,
  isInside,
  isOverlapping,
  type Box,
} from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import { getQuarterFrames } from "../../PrivateCaseConversation/__tests__/makePresetStage";
import {
  drawPlan,
  getPlanInk,
  PLAN_INPUTS,
  planStage,
  type PlanShot,
} from "./planStage";
import type { Input } from "../SchemaPlanLocalExecution.schema";

const { getTheme, paintThemes, timingThemes } = planStage;

/** The built-in themes, and those that change lines, cards or tempo most. */
const CROSSING_THEMES = [
  "classic",
  "avandar",
  "figtree-studio",
  "inter-studio",
  "thickest-lines",
  "wildest-lines",
  "clear-cards",
  ...timingThemes,
];

/** One frame of every state in which no card moves. */
const RESTING_FRAMES = [12, 47, 60, 81, 105, 120, 130, 150];

(["default", "rowsHidden", "changed", "longWords"] as const).forEach((name) => {
  test(`no words run into words, lines or the edge: ${name}`, () => {
    paintThemes.forEach((themeName) => {
      RESTING_FRAMES.forEach((frame) => {
        const input = PLAN_INPUTS[name];
        const markup = drawPlan({ frame, input, themeName });
        const where = `${name} ${themeName} f${frame}`;
        assert.deepEqual(listWordClashes({ markup }), [], where);
      });
    });
  });
});

test("the longest fields without a space stay apart in Classic", () => {
  (["dense", "minimum"] as const).forEach((name) => {
    RESTING_FRAMES.forEach((frame) => {
      const markup = drawPlan({ frame, input: PLAN_INPUTS[name] });
      assert.deepEqual(listWordClashes({ markup }), [], `${name} f${frame}`);
    });
  });
});

/** Both cards that go over the border, the plan with its description. */
function _getCards(shot: PlanShot & { input: Input }): Box[] {
  const description = getWordsFromMarkup(drawPlan(shot)).filter(({ label }) => {
    return label === shot.input.boundaryLabels.inbound;
  });
  const plan = getPlanInk({ ...shot, name: "data-inbound" });
  return [
    getUnion(getPlanInk({ ...shot, name: "data-outbound" })),
    getUnion([...plan, ...description]),
  ].flatMap((box) => {
    return box ? [box] : [];
  });
}

/** The rows, their headings and all words that stand still. */
function _getObstacles(shot: PlanShot & { input: Input }): Box[] {
  const { columns, copy, boundaryLabels } = shot.input;
  const { local, remote, outbound } = boundaryLabels;
  const captions = [...Object.values(copy), local, remote, outbound];
  const words = getWordsFromMarkup(drawPlan(shot)).filter(
    ({ label, top, left }) => {
      const isHeading = top > 290 && left < 570;
      return (
        captions.includes(label) ||
        (isHeading && Object.values(columns).includes(label))
      );
    },
  );
  return [...getPlanInk({ ...shot, name: "data-local-table" }), ...words];
}

test("a moving card passes no row, no words and not the other card", () => {
  const themes = ["classic", "avandar", "thickest-lines", "wildest-lines"];
  themes.forEach((themeName) => {
    (["default", "longWords"] as const).forEach((name) => {
      getQuarterFrames({ from: 28, to: 105 }).forEach((frame) => {
        const shot = { input: PLAN_INPUTS[name], frame, themeName };
        const [question, plan] = _getCards(shot);
        const where = `${themeName} ${name} f${frame}`;
        assert.ok(!plan || !isOverlapping(question, plan), where);
        const obstacles = _getObstacles(shot);
        [question, plan].filter(Boolean).forEach((card) => {
          const struck = obstacles.find((obstacle) => {
            return isOverlapping(card, obstacle);
          });
          assert.equal(struck, undefined, where);
        });
      });
    });
  });
});

/** The border, the edges of both sides, and the two ways between them. */
const LINE_NAMES = [
  "data-network-boundary",
  "data-local-boundary",
  "data-remote-boundary",
  "data-outbound-route",
  "data-inbound-route",
];
/** Anything larger than this both ways is an area and not a line. */
const WIDEST_LINE = 14;

/**
 * Every line between the two sides that shows through the words of a card. A
 * line is hidden where an opaque area that is painted after it covers it.
 */
function _listShownLines(shot: PlanShot & { input: Input }): string[] {
  const { boundaryLabels, columns, request } = shot.input;
  const moving = [
    boundaryLabels.inbound,
    request.planLabel,
    request.question,
    ...Object.values(columns),
  ];
  const markup = drawPlan(shot);
  const ink = getPaintedInkFromMarkup(markup);
  const words = getWordsFromMarkup(markup).filter(({ label }) => {
    return moving.includes(label);
  });
  return ink.flatMap((line, index) => {
    const isLine =
      Math.min(line.right - line.left, line.bottom - line.top) <= WIDEST_LINE;
    const isBetween = LINE_NAMES.some((name) => {
      return line.data[name] !== undefined;
    });
    if (!isLine || !isBetween) {
      return [];
    }
    return words.flatMap((word) => {
      const struck = getOverlap(word, line);
      const isHidden =
        struck &&
        ink.slice(index + 1).some((cover) => {
          return (
            cover.opacity === 1 &&
            toRgba(cover.color).a === 1 &&
            isInside(struck, cover)
          );
        });
      return struck && !isHidden
        ? [`${word.label} at x ${struck.left.toFixed(1)}`]
        : [];
    });
  });
}

(
  [
    { name: "default", themeNames: CROSSING_THEMES },
    { name: "longWords", themeNames: CROSSING_THEMES },
    { name: "dense", themeNames: ["classic"] },
  ] as const
).forEach(({ name, themeNames }) => {
  test(`no line shows through the words of a card on its way: ${name}`, () => {
    themeNames.forEach((themeName) => {
      [
        ...getQuarterFrames({ from: 28, to: 42 }),
        ...getQuarterFrames({ from: 82, to: 105 }),
      ].forEach((frame) => {
        const shot = { input: PLAN_INPUTS[name], frame, themeName };
        const where = `${themeName} ${name} f${frame}`;
        assert.deepEqual(_listShownLines(shot), [], where);
      });
    });
  });
});

test("every word is readable on its own card in any theme", () => {
  INK_THEMES.forEach((themeName) => {
    const { ground } = getTheme(themeName).semantic.color;
    RESTING_FRAMES.forEach((frame) => {
      const markup = drawPlan({ frame, themeName });
      const where = `${themeName} f${frame}`;
      assert.deepEqual(listFaintWords({ markup, ground }), [], where);
    });
  });
});

test("the sum and its words are in the part of the stage a film comes close to", () => {
  const { boundaryLabels, request } = PLAN_INPUTS.default;
  ["classic", "avandar"].forEach((themeName) => {
    const words = getWordsFromMarkup(drawPlan({ frame: 150, themeName }));
    [boundaryLabels.result, "5", request.selectedCategory].forEach((label) => {
      const word = words.find((candidate) => {
        return candidate.label === label && candidate.left > 340;
      });
      assert.ok(word, `${themeName} ${label}`);
      assert.ok(word.top > 214 && word.bottom < 526, `${themeName} ${label}`);
      assert.ok(word.right < 570, `${themeName} ${label}`);
    });
  });
});

test("the sum is the largest value, and hidden rows keep their marks and sum", () => {
  const { texts } = getDrawnStockPaintFromMarkup(drawPlan({ frame: 150 }));
  const getSize = (label: string): number => {
    return Math.max(
      ...texts
        .filter((text) => {
          return text.label === label;
        })
        .map(({ fontSize }) => {
          return fontSize;
        }),
    );
  };
  assert.ok(getSize("5") >= 1.5 * getSize("2"));
  const hidden = drawPlan({ frame: 150, input: PLAN_INPUTS.rowsHidden });
  assert.match(hidden, /data-local-result="5"/);
  assert.match(hidden, /data-row-selected="b"/);
  assert.equal(hidden.split("data-hidden-cells=").length - 1, 3);
  assert.doesNotMatch(hidden, /data-raw-value=/);
});

test("labels follow the theme's type scale as far as they have room", () => {
  const { request, copy } = PLAN_INPUTS.default;
  const getSizes = (themeName: string) => {
    const { texts } = getDrawnStockPaintFromMarkup(
      drawPlan({ frame: 150, themeName }),
    );
    return [request.question, request.planLabel, copy.context].map((label) => {
      return texts.find((text) => {
        return text.label === label;
      })?.fontSize;
    });
  };
  assert.deepEqual(getSizes("classic"), [14, 16, 14]);
  getSizes("classic-type-40-spaced-0").forEach((size) => {
    assert.ok(size && size >= 16, `${size}`);
  });
});
