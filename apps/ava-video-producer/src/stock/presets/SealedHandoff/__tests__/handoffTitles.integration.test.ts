/** The titles follow what is painted, and not the edges the paint follows. */
import assert from "node:assert/strict";
import test from "node:test";
import { getQuarterFrames } from "../../PrivateCaseConversation/__tests__/makePresetStage";
import {
  getTheme,
  getTrayGap,
  INPUTS,
  readFrame,
  testUnderEveryTheme,
  type HandoffFrame,
} from "./handoffStage";
import type { Input } from "../SealedHandoff.schema";
import { prop } from "@avandar/utils";

/** The brief of these lines, with titles that tell each other apart. */
function _getInput(lines: readonly string[]): Input {
  return {
    ...INPUTS.default,
    brief: lines.map((line, index) => {
      return { id: `line-${index}`, line };
    }),
    copy: {
      contents: "Contents",
      covered: "Covered",
      received: "Received",
      opened: "Opened",
      example: "Example",
    },
  };
}

function _getTitle(markup: string): string | undefined {
  return markup.match(/aria-label="(Contents|Covered|Received|Opened)"/)?.[1];
}

const WIDE = "W".repeat(36);
const DEFAULT_LINES = INPUTS.default.brief.map(prop("line"));

/**
 * The first frame on which no pixel of a letter lies under a flap or its
 * outline. Chromium painted the letters and the flaps apart from each other,
 * at six pixels a unit, and the pixels they share were counted.
 */
const CLEAR_FRAMES: ReadonlyArray<
  Readonly<{ themeName: string; lines: readonly string[]; clearAt: number }>
> = [
  { themeName: "classic", lines: ["A"], clearAt: 135 },
  { themeName: "classic", lines: ["E"], clearAt: 135 },
  { themeName: "classic", lines: ["T"], clearAt: 135 },
  { themeName: "classic", lines: ["g"], clearAt: 135 },
  { themeName: "classic", lines: ["j"], clearAt: 135 },
  { themeName: "classic", lines: [WIDE], clearAt: 136 },
  { themeName: "classic", lines: ["A", "g"], clearAt: 136 },
  { themeName: "classic", lines: DEFAULT_LINES, clearAt: 136 },
  { themeName: "classic", lines: ["a", "b", "c"], clearAt: 137 },
  { themeName: "classic", lines: ["A", "A", "A", "A"], clearAt: 137 },
  { themeName: "classic", lines: ["g", "g", "g", "g"], clearAt: 137 },
  { themeName: "classic", lines: [WIDE, WIDE, WIDE, WIDE], clearAt: 137 },
  { themeName: "avandar", lines: ["A"], clearAt: 135 },
  { themeName: "avandar", lines: DEFAULT_LINES, clearAt: 136 },
  { themeName: "figtree-studio", lines: ["A"], clearAt: 135 },
  { themeName: "figtree-studio", lines: ["g"], clearAt: 135 },
  { themeName: "figtree-studio", lines: DEFAULT_LINES, clearAt: 136 },
  { themeName: "figtree-studio", lines: ["a", "b", "c"], clearAt: 137 },
  { themeName: "inter-studio", lines: ["A"], clearAt: 135 },
  { themeName: "inter-studio", lines: ["g"], clearAt: 135 },
  { themeName: "inter-studio", lines: DEFAULT_LINES, clearAt: 136 },
  { themeName: "inter-studio", lines: ["a", "b", "c"], clearAt: 137 },
  { themeName: "heavy-lines", lines: ["A"], clearAt: 135 },
  { themeName: "heavy-lines", lines: ["g"], clearAt: 135 },
  { themeName: "heavy-lines", lines: DEFAULT_LINES, clearAt: 136 },
  { themeName: "heavy-lines", lines: ["A", "A", "A", "A"], clearAt: 137 },
  { themeName: "rough-lines", lines: ["A"], clearAt: 135 },
  { themeName: "rough-lines", lines: DEFAULT_LINES, clearAt: 136 },
  { themeName: "wildest-lines", lines: ["A"], clearAt: 135 },
  { themeName: "fast-start", lines: ["A"], clearAt: 133 },
  { themeName: "fast-start", lines: ["g"], clearAt: 133 },
  { themeName: "fast-start", lines: DEFAULT_LINES, clearAt: 135 },
  { themeName: "slow-start", lines: ["A"], clearAt: 137 },
  { themeName: "slow-start", lines: DEFAULT_LINES, clearAt: 139 },
];

CLEAR_FRAMES.forEach(({ themeName, lines, clearAt }) => {
  const brief = lines.join(" / ").slice(0, 40);
  test(`"${brief}" is opened on f${clearAt} under ${themeName}`, () => {
    const input = _getInput(lines);
    const titles = Array.from({ length: 18 }, (_, index) => {
      return _getTitle(
        readFrame({ frame: 124 + index, input, themeName }).markup,
      );
    });
    assert.deepEqual(
      titles,
      titles.map((_, index) => {
        return 124 + index < clearAt ? "Received" : "Opened";
      }),
    );
  });
});

testUnderEveryTheme(
  "received is said once the painted envelope touches the painted tray",
  (themeName) => {
    const input = _getInput(DEFAULT_LINES);
    const isRough = getTheme(themeName).semantic.sketch.shape.roughness > 0;
    // Two lines drawn by hand may each be this far off their edges.
    const slack = isRough ? 3 : 0;
    // The last ones are where outlines touch before the edges they follow do.
    const landing = [108.8, 108.9, 108.95, 108.98, 108.99, 108.999];
    const frames = [...getQuarterFrames({ from: 82, to: 112 }), ...landing];
    frames.forEach((at) => {
      const frame = readFrame({ frame: at, input, themeName });
      const gap = getTrayGap(frame);
      const title = _getTitle(frame.markup);
      const place = `f${at}: ${title} at ${gap}`;
      assert.ok(title === "Covered" || title === "Received", place);
      if (at >= 109) {
        assert.equal(title, "Received", place);
      }
      if (at <= 108) {
        assert.equal(title, "Covered", place);
        assert.ok(gap > 1, place);
      }
      if (Math.abs(gap) > slack) {
        assert.equal(title, gap > 0 ? "Covered" : "Received", place);
      }
    });
  },
);

/** Briefs the schema takes that leave no ink on their sheet. */
const BLANK_BRIEFS = [[" "], ["\u00a0"], ["   ", " "], [" ", " ", " ", " "]];

/** Whether a flap is folded in over any part of the brief's sheet. */
function _isSheetCovered({
  tips: { lower, side, top },
}: Readonly<HandoffFrame>): boolean {
  return side > 24 || lower < 262 || top > 16;
}

/** The frames from f70 on that a blank brief is called opened on. */
function _getBlankOpenings({
  input,
  themeName,
}: Readonly<{ input: Input; themeName: string }>): number[] {
  return Array.from({ length: 98 }, (_, index) => {
    return 70 + index;
  }).filter((at) => {
    const frame = readFrame({ frame: at, input, themeName });
    const title = _getTitle(frame.markup);
    const place = `${JSON.stringify(input.brief)} f${at}`;
    if (at < 109) {
      assert.equal(title, "Covered", place);
    } else if (_isSheetCovered(frame)) {
      assert.equal(title, "Received", place);
    }
    return title === "Opened";
  });
}

testUnderEveryTheme(
  "a blank brief that stays sealed is received to the end",
  (themeName) => {
    BLANK_BRIEFS.forEach((lines) => {
      const input: Input = {
        ..._getInput(lines),
        revealRule: "remain-sealed",
      };
      assert.deepEqual(_getBlankOpenings({ input, themeName }), []);
    });
  },
);

testUnderEveryTheme(
  "a blank brief is opened once the flaps are off its sheet",
  (themeName) => {
    BLANK_BRIEFS.forEach((lines) => {
      const input: Input = { ..._getInput(lines), revealRule: "recipient" };
      const openings = _getBlankOpenings({ input, themeName });
      const place = `${JSON.stringify(lines)}: ${openings}`;
      assert.ok(openings[0] <= 141, place);
      // It stays opened from there to the end.
      assert.equal(openings.length, 168 - openings[0], place);
    });
  },
);
