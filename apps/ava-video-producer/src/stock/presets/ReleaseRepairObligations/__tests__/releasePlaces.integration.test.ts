import assert from "node:assert/strict";
import test from "node:test";
import { mountInDom } from "../../../../../tests/helpers/mountInDom/mountInDom";
import { listFaintWords } from "../../GroupedValuePicker/__tests__/getWordContrastsFromMarkup";
import {
  getWordsFromMarkup,
  listWordClashes,
  type Word,
} from "../../GroupedValuePicker/__tests__/listWordClashes";
import { INK_THEMES } from "../../GroupedValuePicker/__tests__/makeCardStage";
import { getPaintedContrast } from "../../PrivateCaseConversation/__tests__/getPaintedContrast";
import {
  isInside,
  isOverlapping,
  type Box,
} from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import { getQuarterFrames } from "../../PrivateCaseConversation/__tests__/makePresetStage";
import { assertReleaseConnectorClearance } from "../assertReleaseConnectorClearance";
import { METADATA } from "../ReleaseRepairObligations.metadata";
import {
  getFollowUps,
  RELEASE_INPUTS,
  RELEASE_NAMES,
  releaseStage,
} from "./releaseStage";
import type { Shot } from "../../GrievanceRemedyRetest/__tests__/makeMarkedStage";
import type { Input } from "../ReleaseRepairObligations.schema";

const {
  drawShot,
  getMarkedBox,
  getMarkedInk,
  getTheme,
  paintThemes,
  timingThemes,
} = releaseStage;
const BAY_BOX = { left: 550, top: 18, right: 900, bottom: 380 };
const STAGE = { left: 0, top: 0, right: 960, bottom: 600 };
/** Marks of ink that no word may touch. */
const SOLID_MARKS = [
  "data-obligation-unfold",
  "data-register-port",
  "data-register-line",
  "data-held-bracket",
  "data-resolved-mark",
];

/** The numbers in the marks, which have a test of their own. */
const NUMBERS = /<text\b[^>]*>(?:<tspan[^>]*>)?\d(?:<\/tspan>)?<\/text>/gu;
/** The most a figure reaches over the middle of its mark. */
const FIGURE_RISE = 4.7;
/** What a figure leaves free on each side of the room it takes. */
const FIGURE_BEARING = 0.6;
const BAY_EDGE = /<(?:rect|g) data-recipient-bay.*?(?=<g opacity)/u;

/** The words of a frame without the numbers, and what they run into. */
function _getWords({ page, markup }: Readonly<{ page: Box; markup: string }>): {
  words: Word[];
  clashes: string[];
} {
  const wordsOnly = markup.replace(NUMBERS, "");
  const words = getWordsFromMarkup(wordsOnly);
  // The page is opaque, so its words are free of what it is carried over.
  const isBesideBay = words.every((word) => {
    return isInside(word, page) || !isOverlapping(word, BAY_BOX);
  });
  return {
    words,
    clashes: listWordClashes({
      markup: isBesideBay ? wordsOnly.replace(BAY_EDGE, "") : wordsOnly,
    }),
  };
}

/** Fails where words meet words, a line, a mark or an edge of the page. */
function _assertFreeWords(
  shot: Readonly<Shot<Input> & Readonly<{ input: Input; where: string }>>,
) {
  const { where, input } = shot;
  const page = getMarkedBox({ ...shot, name: "data-release-artifact" })!;
  const { words, clashes } = _getWords({ page, markup: drawShot(shot) });
  assert.deepEqual(clashes, [], where);
  const solid = SOLID_MARKS.flatMap((name) => {
    return getMarkedInk({ ...shot, name });
  });
  const boxes = [
    page,
    ...input.issues.flatMap(({ id }) => {
      return ["data-page-mark", "data-register-mark"].flatMap((name) => {
        return getMarkedBox({ ...shot, name, value: id }) ?? [];
      });
    }),
  ];
  assert.ok(words.length > 4 && boxes.length > 0, where);
  words.forEach((word) => {
    const label = `${where} ${word.label}`;
    assert.ok(isInside(word, STAGE), label);
    [...solid, ...boxes.slice(1)].forEach((ink) => {
      assert.ok(!isOverlapping(word, ink), label);
    });
    assert.ok(!isOverlapping(word, page) || isInside(word, page), label);
  });
}

/** How far a number is from the slanted lines of its notch, or past them. */
function _getNotchRoom({
  word,
  notch,
}: Readonly<{ word: Box; notch: Box }>): number {
  const middle = (notch.top + notch.bottom) / 2;
  const rise = Math.max(middle - word.top, word.bottom - middle);
  // The box of the notch goes around its lines, which are 2 wide.
  const half = (notch.bottom - notch.top) / 2 - 1;
  const tip = notch.right - 1 - notch.left;
  const side = notch.left + tip * (1 - Math.min(rise, FIGURE_RISE) / half);
  const line = Math.hypot(tip, half) / half;
  return side - line - (word.right - FIGURE_BEARING);
}

test("every number stands inside its mark, off the edge of the page", () => {
  RELEASE_NAMES.forEach((name) => {
    const input = RELEASE_INPUTS[name];
    paintThemes.forEach((themeName) => {
      [35, 94, 143.5, 150].forEach((frame) => {
        const shot = { frame, input, themeName };
        const where = `${name} ${themeName} f${frame}`;
        const page = getMarkedInk({ ...shot, name: "data-release-artifact" });
        const edge = page.at(-1)!;
        const marks = ["data-page-mark", "data-register-mark"].flatMap(
          (mark) => {
            return input.issues.flatMap(({ id }) => {
              return getMarkedBox({ ...shot, name: mark, value: id }) ?? [];
            });
          },
        );
        const numbers = [...drawShot(shot).matchAll(NUMBERS)].length;
        assert.equal(numbers, marks.length, where);
        const words = getWordsFromMarkup(drawShot(shot)).filter(({ label }) => {
          return /^\d$/u.test(label);
        });
        assert.equal(words.length, marks.length, where);
        words.forEach((word) => {
          const mark = marks.find((box) => {
            return isInside(word, box);
          });
          assert.ok(mark, `${where} ${word.label}`);
          if (input.issueMarks === "margin-notches" && word.top < 380) {
            assert.ok(word.left >= edge.left + 2, `${where} ${word.label}`);
          }
          if (input.issueMarks === "margin-notches") {
            const room = _getNotchRoom({ word, notch: mark });
            // A line drawn by hand strays by up to 1.5.
            const stray = themeName.startsWith("rough") ? 1.5 : 0;
            assert.ok(room >= -stray, `${where} ${room.toFixed(2)}`);
          }
        });
      });
    });
  });
});

RELEASE_NAMES.forEach((name) => {
  test(`no words run into words, lines, marks or the page's edge: ${name}`, () => {
    const input = RELEASE_INPUTS[name];
    paintThemes.forEach((themeName) => {
      [35, 74, 106, 122, 150].forEach((frame) => {
        const where = `${name} ${themeName} f${frame}`;
        _assertFreeWords({ frame, input, themeName, where });
      });
    });
  });
});

test("the page meets no word, line or row on its way", () => {
  (["default", "dense", "mixedShared"] as const).forEach((name) => {
    const input = RELEASE_INPUTS[name];
    ["classic", "thickest-lines"].forEach((themeName) => {
      getQuarterFrames({ from: 95, to: 147 }).forEach((frame) => {
        const where = `${name} ${themeName} f${frame}`;
        _assertFreeWords({ frame, input, themeName, where });
        const shot = { frame, input, themeName };
        const page = getMarkedBox({ ...shot, name: "data-release-artifact" })!;
        ["data-obligation-unfold", "data-register-mark"].forEach((mark) => {
          getMarkedInk({ ...shot, name: mark }).forEach((ink) => {
            // A line may start on the edge of the page itself.
            const paper = { ...page, left: page.left + 2 };
            assert.ok(!isOverlapping(paper, ink), `${where} ${mark}`);
          });
        });
      });
    });
  });
});

test("each line leaves its own mark and passes all words and boxes by", () => {
  RELEASE_NAMES.forEach((name) => {
    const input = RELEASE_INPUTS[name];
    [66, 81, 94].forEach((frame) => {
      const shot = { frame, input };
      assertReleaseConnectorClearance(drawShot(shot));
      getFollowUps(input).forEach(({ id }) => {
        const mark = getMarkedBox({
          ...shot,
          name: "data-page-mark",
          value: id,
        })!;
        const line = getMarkedBox({
          ...shot,
          name: "data-obligation-unfold",
          value: id,
        })!;
        assert.ok(line.right >= mark.left - 0.5, `${name} ${id}`);
        assert.ok(line.right <= mark.left + 2, `${name} ${id}`);
        assert.ok(
          line.top >= mark.top - 1 && line.top <= mark.bottom,
          `${name} ${id}`,
        );
      });
    });
  });
});

test("the rows stand under each other in the authored order", () => {
  RELEASE_NAMES.forEach((name) => {
    const input = RELEASE_INPUTS[name];
    const boxes = getFollowUps(input).map(({ id }) => {
      return getMarkedBox({
        frame: 150,
        input,
        name: "data-register-mark",
        value: id,
      })!;
    });
    boxes.slice(1).forEach((box, index) => {
      assert.ok(box.top >= boxes[index].bottom, name);
      assert.equal(box.left, boxes[index].left, name);
    });
  });
});

test("no mark on the page covers another", () => {
  RELEASE_NAMES.forEach((name) => {
    const input = RELEASE_INPUTS[name];
    ["classic", "thickest-lines"].forEach((themeName) => {
      const boxes = input.issues.flatMap(({ id }) => {
        return (
          getMarkedBox({
            frame: 150,
            input,
            themeName,
            name: "data-page-mark",
            value: id,
          }) ?? []
        );
      });
      boxes.forEach((box, index) => {
        boxes.slice(index + 1).forEach((other) => {
          assert.ok(!isOverlapping(box, other), `${name} ${themeName}`);
        });
      });
    });
  });
});

test("every word is readable in any theme", () => {
  INK_THEMES.forEach((themeName) => {
    const { ground } = getTheme(themeName).semantic.color;
    (["default", "changed", "mixedShared"] as const).forEach((name) => {
      [35, 66, 94, 150].forEach((frame) => {
        const markup = drawShot({
          frame,
          input: RELEASE_INPUTS[name],
          themeName,
        });
        assert.deepEqual(
          listFaintWords({ markup, ground }),
          [],
          `${name} ${themeName} f${frame}`,
        );
      });
    });
  });
});

test("a resolved mark never stands out more than an open one", () => {
  INK_THEMES.filter((themeName) => {
    return themeName !== "clear-colors";
  }).forEach((themeName) => {
    const { ground } = getTheme(themeName).semantic.color;
    const input = RELEASE_INPUTS.default;
    const [resolved, open] = input.issues.map(({ id }) => {
      const { color, opacity } = getMarkedInk({
        frame: 60,
        input,
        themeName,
        name: "data-page-mark",
        value: id,
      }).at(-1)!;
      return getPaintedContrast({ fill: color, opacity, ground });
    });
    assert.ok(resolved <= open + 0.01, themeName);
    assert.ok(resolved >= 1.45, themeName);
  });
});

test("nothing changes from f150 until the loop fade", () => {
  timingThemes.forEach((themeName) => {
    (["default", "changed"] as const).forEach((name) => {
      const shot = { input: RELEASE_INPUTS[name], themeName };
      const settled = drawShot({ ...shot, frame: 150 });
      [152, 160, 167].forEach((frame) => {
        assert.equal(drawShot({ ...shot, frame }), settled, themeName);
      });
    });
  });
});

test("any order of frames in one mounted picture gives the same picture", async (context) => {
  const tree = mountInDom(context);
  const frames = [0, 12, 30, 40, 55, 66, 82, 95, 100, 107, 120, 139, 143, 150];
  const order = [...frames, ...[...frames].reverse(), 179, 42.5, 104.75, 36];
  await order.reduce<Promise<void>>(async (previous, frame) => {
    await previous;
    const input = RELEASE_INPUTS.mixedShared;
    const element = releaseStage.makeElement({ frame, input });
    assert.equal(
      await tree.draw(element),
      await tree.drawFresh(element),
      `f${frame}`,
    );
  }, Promise.resolve());
});

test("the described beats follow each other and name the real cues", () => {
  const beats = METADATA.motionBeats;
  beats.slice(1).forEach(({ startFrame }, index) => {
    assert.equal(startFrame, beats[index].endFrame + 1);
  });
  assert.deepEqual(
    beats.map(({ startFrame }) => {
      return startFrame;
    }),
    [12, 36, 82, 107, 147],
  );
});
