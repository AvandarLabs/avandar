/** That words, numbers and samples stand clear, each next to its own thing. */
import assert from "node:assert/strict";
import test from "node:test";
import { getLetterBoxFromDrawnText } from "../../PrivateCaseConversation/__tests__/getLetterBoxFromDrawnText";
import {
  getDistance,
  getUnion,
  isInside,
  isOverlapping,
  type Box,
} from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import { INPUTS, THEMED_INPUTS } from "./fundingInputs";
import {
  BUILT_IN_THEMES,
  getInkByData,
  getPartBox,
  getTheme,
  readFrame,
  themeNames,
  type FundingFrame,
} from "./fundingStage";
import {
  getLinePiecesFromMarkup,
  isLineThroughBox,
} from "./getLinePiecesFromMarkup";
import type { Input } from "../PooledDonorAllocation.schema";
import type { FundingCase } from "./fundingTimes";
import { propEq } from "@avandar/utils";

const STAGE: Box = { left: 8, top: 8, right: 952, bottom: 594 };
/** The farthest a sample or a count may be from the words that name it. */
const NEAR = 24;

const LONG = ["dense", "1-13-fan", "13-1-side-by-side"];
const WORDED_CASES: FundingCase[] = [
  ...Object.entries(INPUTS).map(([name, input]) => {
    return { name: `classic, ${name}`, themeName: "classic", input };
  }),
  ...BUILT_IN_THEMES.slice(1).flatMap((themeName) => {
    return LONG.map((name) => {
      const input = INPUTS[name];
      return { name: `${themeName}, ${name}`, themeName, input };
    });
  }),
  ...themeNames.slice(1).flatMap((themeName) => {
    return ["default", "three requests"].map((name) => {
      const input = THEMED_INPUTS[name];
      return { name: `${themeName}, ${name}`, themeName, input };
    });
  }),
];

/** Something on a frame, with a name for a failure. */
type Thing = { name: string; box: Box };

/** All words and numbers that are not on a credit. */
function _getWords({ texts, credits }: Readonly<FundingFrame>): Thing[] {
  return texts
    .map((text) => {
      return { name: text.label, box: getLetterBoxFromDrawnText(text) };
    })
    .filter(({ box }) => {
      return !credits.some(({ body, tag }) => {
        return isInside(box, getUnion([body, tag])!);
      });
    });
}

/** Lines and bodies words may not touch. A number stands in its own place. */
function _getThings({ ink }: Readonly<FundingFrame>): Thing[] {
  return ink
    .filter(({ data }) => {
      const isRoom = "data-funding-pool" in data || "data-envelope" in data;
      return !isRoom && !("data-request-tag" in data);
    })
    .map((box) => {
      return { name: JSON.stringify(box.data), box };
    });
}

function _assertWordsClear({
  drawn,
  at,
}: Readonly<{ drawn: FundingFrame; at: string }>): void {
  const words = _getWords(drawn);
  const things = _getThings(drawn);
  words.forEach((word, index) => {
    assert.ok(isInside(word.box, STAGE), `${word.name} leaves the stage ${at}`);
    [...words.slice(index + 1), ...things].forEach((other) => {
      const isClear = !isOverlapping(word.box, other.box);
      assert.ok(isClear, `${word.name} is on ${other.name} ${at}`);
    });
  });
}

/** Words cross no line of the pool or of an envelope. */
function _assertOffTheLines({
  drawn,
  at,
}: Readonly<{ drawn: FundingFrame; at: string }>): void {
  const pieces = getLinePiecesFromMarkup({
    markup: drawn.markup,
    names: ["data-funding-pool", "data-envelope"],
  });
  assert.ok(pieces.length > 0, `no lines ${at}`);
  _getWords(drawn).forEach(({ name, box }) => {
    const isCrossed = pieces.some((piece) => {
      return isLineThroughBox({ piece, box });
    });
    assert.ok(!isCrossed, `a line runs through ${name} ${at}`);
  });
}

WORDED_CASES.forEach(({ name, themeName, input }) => {
  test(`words and numbers stand clear of everything: ${name}`, () => {
    [12, 35, 41, 48, 61, 68, 73, 78, 84, 91, 96, 106, 118, 127, 150].forEach(
      (frame) => {
        const drawn = readFrame({ frame, themeName, input });
        _assertWordsClear({ drawn, at: `on f${frame}` });
        _assertOffTheLines({ drawn, at: `on f${frame}` });
      },
    );
  });
});

/** Where some authored words are painted, the nth time they are. */
function _getBoxOfWords({
  drawn,
  words,
}: Readonly<{ drawn: FundingFrame; words: string }>): Box {
  const text = drawn.texts.find(propEq("label", words));
  assert.ok(text, `${words} is not on screen`);
  return getLetterBoxFromDrawnText(text);
}

const NAMED: Array<{ sample: string; label: keyof Input["labels"] }> = [
  { sample: "credit", label: "unit" },
  { sample: "earmarked", label: "earmarked" },
  { sample: "flexible", label: "flexible" },
  { sample: "allocated", label: "allocated" },
];

themeNames.forEach((themeName) => {
  test(`each word of the legend has its sample beside it: ${themeName}`, () => {
    const input = INPUTS.default;
    const drawn = readFrame({ frame: 12, themeName, input });
    NAMED.forEach(({ sample, label }) => {
      const words = _getBoxOfWords({ drawn, words: input.labels[label] });
      const own = { ink: drawn.ink, name: "data-legend", value: sample };
      const box = getPartBox(own);
      assert.ok(box.right <= words.left, `${sample} is not before its words`);
      assert.ok(words.left - box.right <= NEAR, `${sample} is far off`);
      assert.ok(
        box.top < words.bottom && box.bottom > words.top,
        `${sample} is not in line with its words`,
      );
    });
  });

  test(`the pool's count is in the pool, beside its words: ${themeName}`, () => {
    const input = INPUTS.default;
    [12, 61, 150].forEach((frame) => {
      const drawn = readFrame({ frame, themeName, input });
      const pool = getPartBox({ ink: drawn.ink, name: "data-funding-pool" });
      const count = _getCountBox({ drawn, name: "data-pool-balance" });
      const words = _getBoxOfWords({ drawn, words: input.labels.remaining });
      assert.ok(isInside(count, pool), `the count is outside on f${frame}`);
      assert.ok(isInside(words, pool), `its words are outside on f${frame}`);
      assert.ok(getDistance(count, words) <= 2 * NEAR, `far off on f${frame}`);
    });
  });
});

/** The box of the number painted under a `data-*` name. */
function _getCountBox({
  drawn: { markup, texts },
  name,
}: Readonly<{ drawn: FundingFrame; name: string }>): Box {
  const [before, after] = markup.split(new RegExp(`${name}(?=[^<]*>)`));
  assert.ok(after, `no ${name}`);
  // The texts are in the order of the markup.
  const text = texts[before.split("<text").length - 2];
  assert.ok(text, `${name} is not painted`);
  return getLetterBoxFromDrawnText(text);
}

BUILT_IN_THEMES.forEach((themeName) => {
  test(`a request's number looks like the tags of its credits: ${themeName}`, () => {
    const input = INPUTS["three requests"];
    const drawn = readFrame({ frame: 150, themeName, input });
    input.requests.forEach(({ id, label }, index) => {
      const [ink] = getInkByData({
        ink: drawn.ink,
        name: "data-request-tag",
        value: id,
      });
      assert.ok(ink, `${id} has no tag`);
      const { highlight } = getTheme(themeName).semantic.color;
      assert.equal(ink.color, highlight);
      const number = _getWords(drawn).find(({ name, box }) => {
        return name === String(index + 1) && isInside(box, ink);
      });
      assert.ok(number, `the number of ${id} is not on its tag`);
      const words = _getBoxOfWords({ drawn, words: label });
      assert.ok(words.left - ink.right <= NEAR && words.left >= ink.right);
      const total = `data-allocation-total="${id}"`;
      const count = _getCountBox({ drawn, name: total });
      const envelope = { ink: drawn.ink, name: "data-envelope", value: id };
      assert.ok(isInside(count, getPartBox(envelope)), "the count is off");
      assert.ok(getDistance(count, ink) >= 12, "number and count are one");
    });
    _assertSameShape(drawn);
  });
});

/** The path of a tag, whatever its size, from its first corner on. */
function _getOutline(d: string): string {
  const points = [...d.matchAll(/([MLHV])\s*(-?[\d.]+)(?:[ ,](-?[\d.]+))?/g)];
  const size = Math.abs(Number(points[0][2]));
  return points
    .map(([, letter, ...values]) => {
      const scaled = values.filter(Boolean).map((value) => {
        return (Number(value) / size).toFixed(2);
      });
      return `${letter}${scaled.join(" ")}`;
    })
    .join(" ");
}

/** The tags of requests and of earmarked credits have the same outline. */
function _assertSameShape({ markup }: Readonly<FundingFrame>): void {
  const read = (name: string): string[] => {
    const groups = markup.split(`${name}="`).slice(1);
    return groups.map((group) => {
      return _getOutline(group.match(/ d="([^"]*)"/)![1]);
    });
  };
  const [ofRequests, ofCredits] = [
    read("data-request-tag"),
    read("data-earmark-tag"),
  ];
  assert.ok(ofRequests.length > 0 && ofCredits.length > 0);
  assert.equal(new Set([...ofRequests, ...ofCredits]).size, 1);
}

test("counts follow the letter spacing of the theme", () => {
  const themeName = "wide-counts";
  const { value } = getTheme(themeName).semantic.text.graphic;
  const { markup } = readFrame({ frame: 61, themeName, input: INPUTS.default });
  const counts = markup.match(
    /<text[^>]*data-(?:pool-balance|allocation-total)[^>]*>/g,
  )!;
  assert.equal(counts.length, 3);
  counts.forEach((count) => {
    const [size, spacing] = ["font-size", "letter-spacing"].map((name) => {
      return Number(count.match(new RegExp(` ${name}="([^"]*)"`))?.[1]);
    });
    assert.ok(Math.abs(spacing - size * value.letterSpacing!) < 0.01, count);
  });
});

test("words and numbers keep their size where there is room", () => {
  const { markup } = readFrame({
    frame: 61,
    themeName: "classic",
    input: INPUTS.default,
  });
  const readSizes = (label: string): Set<number> => {
    const texts = [...markup.matchAll(/<text([^>]*)>(.*?)<\/text>/g)];
    const sizes = texts
      .filter(([, , letters]) => {
        return letters!.replace(/<[^>]*>/g, "") === label;
      })
      .map(([, attributes]) => {
        return Number(attributes!.match(/ font-size="([^"]*)"/)?.[1]);
      });
    return new Set(sizes);
  };
  ["10", "0"].forEach((count) => {
    assert.deepEqual(readSizes(count), new Set([22]), count);
  });
  ["Shared pool", "Request", "Example food transport", "Earmarked"].forEach(
    (label) => {
      assert.deepEqual(readSizes(label), new Set([14]), label);
    },
  );
  assert.deepEqual(readSizes("A"), new Set([12]), "the mark of a donor");
  assert.deepEqual(
    readSizes("1"),
    new Set([10, 15]),
    "a credit's tag, a request's tag",
  );
});

test("turning the totals off takes away the counts and nothing else", () => {
  const shown = INPUTS.default;
  const hidden: Input = { ...shown, showAllocationTotals: false };
  [12, 48, 75, 98, 150].forEach((frame) => {
    const [all, fewer] = [shown, hidden].map((input) => {
      return readFrame({ frame, input }).markup;
    });
    const without = all.replace(
      /<text[^>]*data-(?:pool-balance|allocation-total)[^>]*>\d+<\/text>/g,
      "",
    );
    assert.notEqual(without, all);
    assert.equal(fewer, without, `on f${frame}`);
  });
});
