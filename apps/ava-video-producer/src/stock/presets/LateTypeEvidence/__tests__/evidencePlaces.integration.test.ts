import assert from "node:assert/strict";
import test from "node:test";
import { listFaintWords } from "../../GroupedValuePicker/__tests__/getWordContrastsFromMarkup";
import {
  getWordsFromMarkup,
  listWordClashes,
} from "../../GroupedValuePicker/__tests__/listWordClashes";
import { INK_THEMES } from "../../GroupedValuePicker/__tests__/makeCardStage";
import { assertFollowsSentinelTheme } from "../../PrivateCaseConversation/__tests__/assertFollowsSentinelTheme";
import { getPaintedContrast } from "../../PrivateCaseConversation/__tests__/getPaintedContrast";
import {
  getPaintedInkFromMarkup,
  isOverlapping,
  type Box,
  type Ink,
} from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import { getQuarterFrames } from "../../PrivateCaseConversation/__tests__/makePresetStage";
import {
  EVIDENCE_INPUT_NAMES,
  EVIDENCE_INPUTS,
  evidenceStage,
  FEW_THEMES,
} from "./evidenceStage";

const { draw, getTheme, paintThemes } = evidenceStage;

EVIDENCE_INPUT_NAMES.forEach((name) => {
  test(`no words run into words or lines in any theme: ${name}`, () => {
    paintThemes.forEach((themeName) => {
      [12, 48, 49, 57, 81, 100, 128].forEach((frame) => {
        const input = EVIDENCE_INPUTS[name];
        const markup = draw({ input, frame, themeName });
        assert.deepEqual(
          listWordClashes({ markup }),
          [],
          `${name} ${themeName} f${frame}`,
        );
      });
    });
  });
});

test("every word is readable on what it stands on in any theme", () => {
  [...new Set([...INK_THEMES, ...paintThemes])].forEach((themeName) => {
    const { ground } = getTheme(themeName).semantic.color;
    (["default", "changed"] as const).forEach((name) => {
      [48, 57, 100, 128].forEach((frame) => {
        const markup = draw({
          input: EVIDENCE_INPUTS[name],
          frame,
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

/** The box of each copy on its way, as its own card is painted. */
function _getCopyBoxes(markup: string): Box[] {
  return [
    ...markup.matchAll(/<g[^>]*data-output-value[^>]*>.*?<rect([^>]*)>/g),
  ].map(([, attributes]) => {
    const [x, y, width, height] = ["x", "y", "width", "height"].map((name) => {
      return Number(attributes.match(new RegExp(` ${name}="([^"]*)"`))![1]);
    });
    return { left: x, right: x + width, top: y, bottom: y + height };
  });
}

test("a copy on its way covers no original, bracket, heading or other copy", () => {
  FEW_THEMES.concat(
    "widest-tracking-tall",
    "classic-type-96-spaced-0.4",
    "thickest-lines",
  ).forEach((themeName) => {
    EVIDENCE_INPUT_NAMES.forEach((name) => {
      const input = EVIDENCE_INPUTS[name];
      getQuarterFrames({ from: 101, to: 128 }).forEach((frame) => {
        const markup = draw({ input, frame, themeName });
        const copies = _getCopyBoxes(markup);
        const words = getWordsFromMarkup(markup);
        const brackets = getPaintedInkFromMarkup(markup).filter(({ data }) => {
          return data["data-review-bracket"] !== undefined;
        });
        assert.ok(copies.length > 0);
        copies.forEach((copy, index) => {
          const where = `${themeName} ${name} f${frame} copy ${index}`;
          const isInside = ({ top, bottom }: Box) => {
            return top >= copy.top && bottom <= copy.bottom;
          };
          const struck = words.filter((word) => {
            const isOwn = isInside(word) && word.left >= copy.left + 20;
            return isOverlapping(word, copy) && !isOwn;
          });
          assert.deepEqual(struck, [], where);
          brackets.concat(copies.slice(index + 1) as Ink[]).forEach((other) => {
            assert.ok(!isOverlapping(copy, other), where);
          });
        });
        const own = words.filter(({ left, top, bottom }) => {
          return copies.some((copy) => {
            return (
              left >= copy.left && top >= copy.top && bottom <= copy.bottom
            );
          });
        });
        assert.equal(own.length, copies.length, `${themeName} ${name}`);
      });
    });
  });
});

test("waiting copies and the panel never stand out more than kept ones", () => {
  INK_THEMES.forEach((themeName) => {
    const { ground } = getTheme(themeName).semantic.color;
    const getMost = ({
      name,
      mark,
    }: Readonly<{ name: "default" | "holdShown"; mark: string }>) => {
      const markup = draw({
        input: EVIDENCE_INPUTS[name],
        frame: 128,
        themeName,
      });
      const contrasts = getPaintedInkFromMarkup(markup)
        .filter(({ data, color }) => {
          const { highlight } = getTheme(themeName).semantic.color;
          return data[mark] !== undefined && color !== highlight;
        })
        .map(({ color, opacity }) => {
          return getPaintedContrast({ fill: color, opacity, ground });
        });
      return Math.max(...contrasts);
    };
    const most = Math.max(
      getMost({ name: "default", mark: "data-kept-copy" }),
      1.5,
    );
    ["data-waiting-copy", "data-waiting-panel"].forEach((mark) => {
      const contrast = getMost({ name: "holdShown", mark });
      assert.ok(contrast <= most * 1.02, `${themeName} ${mark} ${contrast}`);
      assert.ok(contrast >= 1.4, `${themeName} ${mark} ${contrast}`);
    });
  });
});

test("nothing leaves its place, however rough or thick the lines are", () => {
  ["rough-lines", "wildest-lines", "thickest-lines", "heavy-lines"].forEach(
    (themeName) => {
      EVIDENCE_INPUT_NAMES.forEach((name) => {
        [48, 53, 70, 100, 110, 128].forEach((frame) => {
          const markup = draw({
            input: EVIDENCE_INPUTS[name],
            frame,
            themeName,
          });
          getPaintedInkFromMarkup(markup).forEach((ink) => {
            const where = `${themeName} ${name} f${frame} ${JSON.stringify(ink)}`;
            assert.ok(ink.left >= 36 && ink.right <= 884, where);
            assert.ok(ink.top >= 213 && ink.bottom <= 530, where);
          });
        });
      });
    },
  );
});

test("the evidence follows the theme", () => {
  (["default", "holdShown"] as const).forEach((name) => {
    assertFollowsSentinelTheme({
      request: {
        preset: "late-type-evidence",
        schemaVersion: 1,
        input: EVIDENCE_INPUTS[name],
      },
      frames: [20, 48, 52, 70, 86, 100, 108, 128],
      marks: [
        "data-late-cell",
        "data-review-bracket",
        ...(name === "default"
          ? ["data-kept-copy"]
          : ["data-waiting-copy", "data-waiting-panel"]),
      ],
    });
  });
});
