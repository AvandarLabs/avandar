/** Nothing before its cue, one of each label, and the theme's own sizes. */
import assert from "node:assert/strict";
import test from "node:test";
import { propEq } from "@avandar/utils";
import { getQuarterFrames } from "../../PrivateCaseConversation/__tests__/makePresetStage";
import {
  draw,
  getInputNames,
  getMark,
  getWord,
  getWords,
  INPUTS,
  readFrame,
  themeNames,
} from "./conflictStage";

const { default: DEFAULT } = INPUTS;

/** Stretches in which the picture stands still, up to the next cue. */
const REST = [
  { from: 25, to: 25.75 },
  { from: 44, to: 44.75 },
  { from: 77, to: 87.75 },
  { from: 99, to: 99.75 },
  { from: 113, to: 113.75 },
  { from: 124, to: 124.75 },
  { from: 128, to: 149 },
];

themeNames.forEach((themeName) => {
  test(`nothing changes before the next cue under ${themeName}`, () => {
    REST.forEach(({ from, to }) => {
      const resting = draw({ frame: from, input: DEFAULT, themeName });
      getQuarterFrames({ from, to }).forEach((frame) => {
        assert.equal(
          draw({ frame, input: DEFAULT, themeName }),
          resting,
          `f${frame}`,
        );
      });
    });
  });
});

themeNames.forEach((themeName) => {
  test(`each step answers on its very frame under ${themeName}`, () => {
    const read = (frame: number) => {
      return readFrame({ frame, input: DEFAULT, themeName });
    };
    const [resting, moving] = [read(44.75), read(45)];
    assert.ok(moving.panels[0].left < resting.panels[0].left);
    assert.equal(getMark(read(87.75)).opacity, 1);
    assert.ok(getMark(read(88)).opacity < 1);
    const getTitle = (frame: number): number => {
      return getWord(read(frame), DEFAULT.openingLabel)?.opacity ?? 0;
    };
    assert.equal(getTitle(124.75), 1);
    assert.ok(getTitle(125) < 1);
  });
});

["classic", "figtree-studio", "slowest-everything", "tempo-0-together"].forEach(
  (themeName) => {
    test(`no label is ever painted twice under ${themeName}`, () => {
      getQuarterFrames({ from: 12, to: 150 }).forEach((frame) => {
        const labels = getWords(
          readFrame({ frame, input: DEFAULT, themeName }),
        ).map(({ label }) => {
          return label;
        });
        assert.equal(new Set(labels).size, labels.length, `f${frame}`);
      });
    });
  },
);

[
  "large-mark",
  "larger-mark",
  "largest-mark",
  "larger-studio-mark",
  "spaced-mark",
  "spaced-studio-mark",
].forEach((themeName) => {
  test(`the mark stays under the title and between the panels under ${themeName}`, () => {
    getInputNames(themeName).forEach((name) => {
      const input = INPUTS[name];
      [12, 25, 30, 44.75, 48, 60, 77, 87.75, 92].forEach((frame) => {
        const read = readFrame({ frame, input, themeName });
        const mark = getMark(read);
        const title = getWord(read, input.openingLabel);
        const where = `${name} f${frame}`;
        assert.ok(title, where);
        assert.ok(mark.top >= title.bottom + 2, `${where}: ${mark.top}`);
        assert.ok(mark.left >= read.panels[0].right, `${where}: ${mark.left}`);
        assert.ok(mark.right <= read.panels[1].left, where);
        assert.ok(mark.bottom - mark.top >= 20, where);
      });
    });
  });
});

test("a mark that fits keeps the theme's own size", () => {
  const getHeight = (themeName: string): number => {
    const read = readFrame({ frame: 48, input: DEFAULT, themeName });
    const { top, bottom } = getMark(read);
    return bottom - top;
  };
  assert.ok(Math.abs(getHeight("large-mark") / getHeight("classic") - 3) < 0.1);
});

/** The type size a label is painted in. */
function _getSize({
  themeName,
  label,
}: Readonly<{ themeName: string; label: string }>): number {
  return readFrame({ frame: 124, input: DEFAULT, themeName }).texts.find(
    propEq("label", label),
  )!.fontSize;
}

test("each label follows its step of the type scale as far as it fits", () => {
  const { openingLabel, connectorLabel, statements, qualifier } = DEFAULT;
  [
    { step: "2xl", label: openingLabel, size: 20 },
    { step: "2xl", label: statements[0].claim, size: 20 },
    { step: "2xl", label: qualifier, size: 20 },
    { step: "md", label: statements[0].context, size: 16 },
    { step: "xl", label: connectorLabel, size: 18 },
  ].forEach(({ step, label, size }) => {
    assert.equal(_getSize({ themeName: "classic", label }), size, label);
    const largest = _getSize({ themeName: `font-step-${step}-at-96`, label });
    assert.ok(largest > size, `${label}: ${largest}`);
    // No fitted type is larger than 32, whatever the step says.
    [36, 40].forEach((step96) => {
      const themeName = `font-step-${step}-at-${step96}`;
      assert.equal(_getSize({ themeName, label }), largest, label);
    });
  });
});

test("panel borders follow the theme's lines and keep the panels in place", () => {
  const getBorder = (markup: string): number => {
    const panel = markup.split("data-statement-panel=")[1];
    return Number(panel.match(/<rect[^>]*stroke-width="([^"]*)"/)?.[1] ?? 1);
  };
  const read = (themeName: string) => {
    return readFrame({ frame: 149, input: DEFAULT, themeName });
  };
  const plain = read("classic");
  assert.equal(getBorder(plain.markup), 1);
  ["heavy-lines", "thickest-lines"].forEach((themeName) => {
    const heavy = read(themeName);
    assert.ok(getBorder(heavy.markup) > 2);
    assert.deepEqual(heavy.panels, plain.panels);
  });
});
