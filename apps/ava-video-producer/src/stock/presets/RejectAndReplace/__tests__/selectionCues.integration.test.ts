/** Nothing before its cue, one of each label, and the theme's own sizes. */
import assert from "node:assert/strict";
import test from "node:test";
import { TextContrast } from "../../../../videoTheme/TextContrast/TextContrast";
import { getQuarterFrames } from "../../PrivateCaseConversation/__tests__/makePresetStage";
import { DEFAULT_INPUT } from "../RejectAndReplace.fixtures";
import {
  draw,
  getInputNames,
  getTheme,
  getWords,
  INPUTS,
  readFrame,
  themeNames,
} from "./selectionStage";
import type { Input } from "../RejectAndReplace.schema";

/** Stretches in which the picture stands still, up to the next cue. */
const REST = [
  { from: 48, to: 62.75 },
  { from: 82, to: 85.75 },
  { from: 118, to: 149 },
];

themeNames.forEach((themeName) => {
  test(`nothing changes before the next cue under ${themeName}`, () => {
    const input = DEFAULT_INPUT;
    REST.forEach(({ from, to }) => {
      const resting = draw({ frame: from, input, themeName });
      getQuarterFrames({ from, to }).forEach((frame) => {
        assert.equal(draw({ frame, input, themeName }), resting, `f${frame}`);
      });
    });
    [62.75, 85.75, 102.75].forEach((frame) => {
      assert.notEqual(
        draw({ frame: frame + 0.25, input, themeName }),
        draw({ frame, input, themeName }),
        `the cue after f${frame}`,
      );
    });
  });
});

["classic", "figtree-studio", "slowest-everything", "tempo-0-together"].forEach(
  (themeName) => {
    test(`no label is ever painted twice under ${themeName}`, () => {
      getQuarterFrames({ from: 12, to: 150 }).forEach((frame) => {
        const { texts } = readFrame({ frame, input: DEFAULT_INPUT, themeName });
        const labels = texts.map(({ label }) => {
          return label;
        });
        assert.equal(new Set(labels).size, labels.length, `f${frame}`);
      });
    });
  },
);

/** Whether a dash and no gap of the slot's upper line is painted at an x. */
function _isDashAt({ markup, x }: Readonly<{ markup: string; x: number }>) {
  const slot = markup.split('data-selection-slot="shared"')[1];
  const get = (name: string): number => {
    return Number(slot.match(new RegExp(` ${name}="([^"]*)"`))?.[1] ?? 0);
  };
  const [dash, gap] = slot
    .match(/stroke-dasharray="([^"]*)"/)![1]
    .split(" ")
    .map(Number);
  // A plain box starts after its corner, a hand-drawn one in the corner.
  const start = slot.startsWith("><rect")
    ? get("x") + Math.min(get("rx"), get("width") / 2, get("height") / 2)
    : Number(slot.match(/ d="M([\d.]+) [^"]*" stroke="#/)![1]);
  const place = x - start + get("stroke-dashoffset");
  const period = dash + gap;
  return ((place % period) + period) % period <= dash;
}

const SPACED: Input = { ...DEFAULT_INPUT, criterion: "W W" };
const OPEN_FEET: Input = { ...DEFAULT_INPUT, criterion: "V V" };

themeNames.forEach((themeName) => {
  test(`the link meets letters and the slot's own line under ${themeName}`, () => {
    [
      { input: SPACED, reach: 9 },
      { input: OPEN_FEET, reach: 11 },
    ].forEach(({ input, reach }) => {
      const read = readFrame({ frame: 118, input, themeName });
      const { link, slot, markup } = read;
      const criterion = getWords(read, input.criterion);
      assert.ok(link && slot && criterion);
      const gap = link.top - criterion.bottom;
      assert.ok(gap >= 0 && gap <= 2, `${input.criterion}: ${gap}`);
      // The feet of the letters stand on both sides of the middle.
      assert.ok(link.left <= 520 - reach, `${link.left}`);
      assert.ok(link.right >= 520 + reach, `${link.right}`);
      assert.ok(Math.abs(link.bottom - slot.top) <= 2);
      assert.ok(_isDashAt({ markup, x: 520 }), "a gap under the link");
    });
  });
});

themeNames.forEach((themeName) => {
  test(`quiet words are never brighter than a name under ${themeName}`, () => {
    const { surface } = getTheme(themeName).semantic.color;
    const { rejected, decisionLabels, replacement } = DEFAULT_INPUT;
    const { texts } = readFrame({
      frame: 149,
      input: DEFAULT_INPUT,
      themeName,
    });
    const getContrast = (label: string): number => {
      const { fill } = texts.find((text) => {
        return text.label === label;
      })!.attributes;
      return TextContrast.getContrastRatioFromColors({
        foreground: fill,
        background: surface,
      });
    };
    const active = getContrast(replacement.label);
    [rejected.reason, decisionLabels.rejected, rejected.label].forEach(
      (label) => {
        assert.ok(getContrast(label) <= active + 1e-9, label);
      },
    );
  });
});

/** The type size a label is painted in. */
function _getSize({
  themeName,
  label,
}: Readonly<{ themeName: string; label: string }>): number {
  return readFrame({ frame: 149, input: DEFAULT_INPUT, themeName }).texts.find(
    (text) => {
      return text.label === label;
    },
  )!.fontSize;
}

test("each label follows its step of the type scale as far as it fits", () => {
  const { criterion, rejected, decisionLabels } = DEFAULT_INPUT;
  [
    { step: "6xl", label: criterion, size: 24 },
    { step: "xs", label: decisionLabels.rejected, size: 14 },
    { step: "xl", label: rejected.label, size: 18 },
    { step: "md", label: rejected.reason, size: 16 },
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

test("card and slot borders follow the theme's lines and stay in place", () => {
  const read = (themeName: string) => {
    return readFrame({ frame: 149, input: DEFAULT_INPUT, themeName });
  };
  const [plain, heavy] = [read("classic"), read("heavy-lines")];
  const getBorder = (markup: string): number => {
    const card = markup.split('data-option="rejected"')[1];
    return Number(card.match(/<rect[^>]*stroke-width="([^"]*)"/)?.[1] ?? 1);
  };
  assert.equal(getBorder(plain.markup), 1);
  assert.ok(getBorder(heavy.markup) > 2);
  assert.deepEqual(heavy.rejected, plain.rejected);
  assert.deepEqual(heavy.slot, plain.slot);
  getInputNames("thickest-lines").forEach((name) => {
    const input = INPUTS[name];
    const { rejected } = readFrame({
      frame: 149,
      input,
      themeName: "thickest-lines",
    });
    assert.deepEqual(rejected, plain.rejected, name);
  });
});
