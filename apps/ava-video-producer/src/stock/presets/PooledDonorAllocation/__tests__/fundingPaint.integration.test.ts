/** That credits, numbers and lines can be told apart in any theme's colors. */
import assert from "node:assert/strict";
import test from "node:test";
import { propEq } from "@avandar/utils";
import { toRgba } from "@mantine/core";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { VideoThemeScope } from "../../../../videoTheme/VideoThemeScope/VideoThemeScope";
import { StockGraphic } from "../../../StockGraphic/StockGraphic";
import { assertFollowsSentinelTheme } from "../../PrivateCaseConversation/__tests__/assertFollowsSentinelTheme";
import { getLetterBoxFromDrawnText } from "../../PrivateCaseConversation/__tests__/getLetterBoxFromDrawnText";
import { getPaintedContrast } from "../../PrivateCaseConversation/__tests__/getPaintedContrast";
import {
  isInside,
  type Ink,
} from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import { INPUTS } from "./fundingInputs";
import {
  draw,
  getFrames,
  getFundingFrameFromMarkup,
  getInkByData,
  readFrame,
  themeNames,
  type FundingFrame,
} from "./fundingStage";

type Colors = Record<string, unknown>;

/** The contrast from which WCAG 2 calls a text or a shape clear. */
const CLEAR = { text: 4.5, shape: 3 };
/** How much more a served envelope has to stand out than a waiting one. */
const LEAD = 1.15;
const HIDDEN = "#ffffff00";
const [GROUND, SURFACE] = ["#0b1219", "#101e28"];

const THEMES: ReadonlyArray<
  Readonly<{ name: string; color: Readonly<Colors>; behind: readonly string[] }>
> = [
  { name: "Classic", color: {}, behind: [GROUND] },
  {
    name: "lines like the ground",
    color: { inactive: GROUND, accent: GROUND, accentAlt: GROUND },
    behind: [GROUND],
  },
  {
    name: "tags like the ground",
    color: { highlight: GROUND, text: HIDDEN },
    behind: [GROUND],
  },
  {
    name: "a ground that lets everything through",
    color: { ground: "#0b121900", surface: "#101e2810" },
    behind: [GROUND],
  },
  {
    name: "light ground, light lines",
    color: {
      ground: "#ffffff",
      surface: "#eef2f5",
      inactive: "#ffffff",
      accentAlt: "#ffffff",
      highlight: "#ffffff",
    },
    behind: ["#ffffff"],
  },
  {
    name: "white cards",
    color: { surface: "#ffffff" },
    behind: [GROUND],
  },
  {
    name: "white cards, white muted text",
    color: { surface: "#ffffff", textMuted: "#ffffff" },
    behind: [GROUND],
  },
  {
    name: "white cards, white accent",
    color: { surface: "#ffffff", accent: "#ffffff" },
    behind: [GROUND],
  },
  {
    name: "light cards",
    color: { surface: "#eef2f5" },
    behind: [GROUND],
  },
  {
    name: "white waiting lines",
    color: { inactive: "#ffffff" },
    behind: [GROUND],
  },
  {
    name: "a clear accent",
    color: { accent: "#ffffff40" },
    behind: [GROUND],
  },
  {
    name: "clear waiting lines",
    color: { inactive: HIDDEN },
    behind: [GROUND],
  },
  {
    name: "light ground, clear lines",
    color: {
      ground: "#ffffff",
      surface: "#eef2f5",
      accent: "#ffffff40",
      inactive: HIDDEN,
    },
    behind: ["#ffffff"],
  },
  {
    name: "a ground painted in another color",
    color: { groundFill: "#728794" },
    behind: ["#728794"],
  },
];

/** One frame as a film shows it, with the theme's own accent. */
function _drawFrame({
  frame,
  color,
}: Readonly<{ frame: number; color: Colors }>): FundingFrame {
  const markup = renderToStaticMarkup(
    createElement(VideoThemeScope, {
      patches: [{ other: { video: { semantic: { color } } } }],
      children: createElement(StockGraphic, {
        preset: "pooled-donor-allocation",
        schemaVersion: 1,
        input: INPUTS.default,
        frame,
      }),
    }),
  );
  // Every text without a name of its own would be read as the whole graphic's.
  return getFundingFrameFromMarkup(
    markup.replace(/(<svg[^>]*) aria-label="[^"]*"/, "$1"),
  );
}

/** What a number or a mark may be painted on, the smallest first. */
const FACES = [
  "data-earmark-tag",
  "data-request-tag",
  "data-token",
  "data-envelope",
];

/** The filled face right behind a text, or undefined on the stage itself. */
function _getFace({
  ink,
  text,
}: Readonly<{
  ink: readonly Ink[];
  text: FundingFrame["texts"][number];
}>): Ink | undefined {
  const box = getLetterBoxFromDrawnText(text);
  return FACES.flatMap((name) => {
    // A shape paints its face first, and then the line around it.
    return getInkByData({ ink, name }).filter((part) => {
      return isInside(box, part);
    });
  })[0];
}

type Painted = { color: Colors; behind: readonly string[] };

/** The least contrast of a color with the grounds it may be painted on. */
function _getLeastContrast({
  fill,
  grounds,
}: Readonly<{ fill: string; grounds: readonly string[] }>): number {
  return Math.min(
    ...grounds.map((ground) => {
      return getPaintedContrast({ fill, opacity: 1, ground });
    }),
  );
}

/** The numbers and marks of one frame that nobody could read. */
function _getFaintNumbers({
  frame,
  color,
  behind,
}: Readonly<Painted & Readonly<{ frame: number }>>): string[] {
  const { texts, ink } = _drawFrame({ frame, color });
  const numbers = texts.filter(({ label }) => {
    return /^(?:\d+|[A-C])$/.test(label);
  });
  assert.ok(numbers.length > 0, `no numbers on f${frame}`);
  return numbers.flatMap((text) => {
    const face = _getFace({ ink, text });
    const contrast = _getLeastContrast({
      fill: text.attributes.fill,
      grounds: face ? [face.color] : behind,
    });
    return contrast >= CLEAR.text
      ? []
      : `${text.label} on f${frame}: ${contrast.toFixed(2)}`;
  });
}

/** The credits, what holds them, and the tags, in the frames of a batch. */
const HOLDERS = [
  "data-funding-pool",
  "data-donor-tray",
  "data-envelope",
  "data-allocation-scoop",
  "data-coordinator-arm",
  "data-request-tag",
  "data-token",
  "data-legend",
];

/** The filled card that a line or a tag is drawn on, if there is one. */
function _getCard({
  ink,
  part,
}: Readonly<{ ink: readonly Ink[]; part: Ink }>): Ink | undefined {
  const [card] = ["data-token", "data-envelope", "data-legend"].flatMap(
    (name) => {
      const value = part.data[name];
      const own = value ? getInkByData({ ink, name, value }) : [];
      // A face is painted before the lines on it. A lone sign has none.
      return own.length > 1 ? own[0] : [];
    },
  );
  return card;
}

/**
 * The lines, tags and signs that are not visible. Those on a card may cross
 * its edge, so they have to be clear of the card and of what is behind it.
 */
function _getFaintHolders({
  frame,
  color,
  behind,
}: Readonly<Painted & Readonly<{ frame: number }>>): string[] {
  const { ink } = _drawFrame({ frame, color });
  const faint = HOLDERS.flatMap((name) => {
    const lines = getInkByData({ ink, name }).filter((part) => {
      // The tint of the pool is not there to be seen by itself.
      return part.opacity === 1 && part !== _getCard({ ink, part });
    });
    assert.ok(lines.length > 0, `no ${name}`);
    return lines.flatMap((part) => {
      const card = _getCard({ ink, part });
      const grounds = card ? [...behind, card.color] : behind;
      const contrast = _getLeastContrast({ fill: part.color, grounds });
      return contrast >= CLEAR.shape
        ? []
        : `${name} in ${part.color}: ${contrast.toFixed(2)}`;
    });
  });
  return [...new Set(faint)];
}

/** How much the lines of one envelope stand out from what is behind it. */
function _getEnvelopeContrast({
  ink,
  behind,
  id,
}: Readonly<{ ink: readonly Ink[]; behind: readonly string[]; id: string }>) {
  const [, line] = getInkByData({ ink, name: "data-envelope", value: id });
  return _getLeastContrast({ fill: line.color, grounds: behind });
}

THEMES.forEach(({ name, color, behind }) => {
  test(`every number can be read: ${name}`, () => {
    const faint = [12, 61, 75, 150].flatMap((frame) => {
      return _getFaintNumbers({ frame, color, behind });
    });
    assert.deepEqual(faint, []);
  });

  test(`what holds credits can be seen: ${name}`, () => {
    const faint = [73, 95].flatMap((frame) => {
      return _getFaintHolders({ frame, color, behind });
    });
    assert.deepEqual(faint, []);
  });

  test(`a served envelope stands out more than a waiting one: ${name}`, () => {
    // The first batch has arrived, and the second one is on its way.
    const { ink } = _drawFrame({ frame: 95, color });
    const [served, waiting] = ["food", "shelter"].map((id) => {
      return _getEnvelopeContrast({ ink, behind, id });
    });
    const found = `${served.toFixed(2)} against ${waiting.toFixed(2)}`;
    assert.ok(served >= LEAD * waiting, found);
  });
});

themeNames.forEach((themeName) => {
  test(`a credit hides what it passes, and its mark stays on it: ${themeName}`, () => {
    const input = INPUTS["three requests"];
    [12, 48, 73, 150].forEach((frame) => {
      const { credits, ink, texts } = readFrame({ frame, themeName, input });
      credits.forEach(({ id, body }) => {
        const [face] = getInkByData({ ink, name: "data-token", value: id });
        assert.equal(toRgba(face.color).a, 1, `${id} lets something through`);
        assert.equal(face.opacity, 1, `${id} lets something through`);
        const mark = texts.find(({ label, ...text }) => {
          const letters = getLetterBoxFromDrawnText({ label, ...text });
          return /^\D/.test(label) && isInside(letters, body);
        });
        assert.ok(mark, `the mark of ${id} is not on it on f${frame}`);
      });
    });
  });
});

test("credits are painted last, so nothing covers them", () => {
  [12, 48, 73, 98, 150].forEach((frame) => {
    const markup = draw({ frame, input: INPUTS.default });
    const firstCredit = markup.indexOf("data-token=");
    [
      "data-funding-pool",
      "data-donor-tray",
      "data-envelope",
      "data-allocation-scoop",
      "data-coordinator-arm",
    ].forEach((name) => {
      assert.ok(markup.lastIndexOf(name) < firstCredit, `${name} on f${frame}`);
    });
  });
});

test("an envelope answers the arrival and not before", () => {
  // Its outline and its colors, both.
  const read = (frame: number): Ink[] => {
    const { ink } = readFrame({ frame, input: INPUTS.default });
    return getInkByData({ ink, name: "data-envelope", value: "food" });
  };
  const arrival = getFrames({ from: 65, to: 85, step: 0.25 }).find((frame) => {
    const { credits } = readFrame({ frame, input: INPUTS.default });
    return credits.some(propEq("request", "food"));
  })!;
  assert.deepEqual(read(arrival - 0.25), read(12), "it is early");
  assert.notDeepEqual(read(arrival), read(12), "it does not answer");
});

test("every line, size and color follows the theme", () => {
  assertFollowsSentinelTheme({
    request: {
      preset: "pooled-donor-allocation",
      schemaVersion: 1,
      input: INPUTS.default,
    },
    frames: [12, 41, 73, 98, 150],
    marks: ["data-legend", "data-allocation-scoop", "data-request-tag"],
  });
});
