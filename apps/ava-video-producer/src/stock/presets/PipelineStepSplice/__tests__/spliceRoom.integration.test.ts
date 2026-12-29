/** Nothing stands on a word: not the landing outline, not a value too large. */
import assert from "node:assert/strict";
import test from "node:test";
import { propEq } from "@avandar/utils";
import { getDrawnStockPaintFromMarkup } from "../../../../../tests/helpers/getDrawnStockPaintFromMarkup/getDrawnStockPaintFromMarkup";
import {
  drawStock,
  getSourceWithThemePatch,
} from "../../../textFit/__tests__/ownBoxStockTextFitTestHelpers";
import { getRenderedTextFitReport } from "../../../textFit/getRenderedTextFitReport/getRenderedTextFitReport";
import { getLetterBoxFromDrawnText } from "../../PrivateCaseConversation/__tests__/getLetterBoxFromDrawnText";
import { getOverlap } from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import { getQuarterFrames } from "../../PrivateCaseConversation/__tests__/makePresetStage";
import {
  getInk,
  INPUTS,
  readFrame,
  themeNames,
  type InputName,
} from "./spliceStage";

/** The themes with see-through cards, and with the widest lines. */
const CLOSEST_THEMES = ["classic", "clear-colors", "thickest-lines"];
const CARD = { width: 140, height: 110 };
const PANEL = { left: 64, right: 896, top: 416, bottom: 570 };

/** Every word a frame's landing outline stands on or behind. */
function _getCoveredWords(
  options: Readonly<{ name: InputName; frame: number; themeName: string }>,
): string[] {
  const { ink, texts } = readFrame(options);
  const outline = getInk({ ink, name: "data-landing-outline" });
  return texts
    .filter((text) => {
      return outline.some((line) => {
        return getOverlap(line, getLetterBoxFromDrawnText(text)) !== undefined;
      });
    })
    .map(({ label }) => {
      return `${options.name} f${options.frame}: ${label}`;
    });
}

themeNames.forEach((themeName) => {
  test(`the landing outline stands on no word under ${themeName}`, () => {
    const frames = CLOSEST_THEMES.includes(themeName)
      ? getQuarterFrames({ from: 39, to: 87 })
      : [39, 48, 60, 72, 76, 78, 78.25, 80, 82, 84, 85.75];
    (["default", "widest 5 middle"] as const).forEach((name) => {
      const covered = frames.flatMap((frame) => {
        return _getCoveredWords({ name, frame, themeName });
      });
      assert.deepEqual(covered, []);
    });
  });
});

themeNames.forEach((themeName) => {
  test(`every step's label stays on its card under ${themeName}`, () => {
    (["default", "widest 3", "widest 5 middle"] as const).forEach((name) => {
      [38, 150].forEach((frame) => {
        const { texts, modules } = readFrame({ name, frame, themeName });
        const place = `${name} f${frame}`;
        const labels = INPUTS[name].steps.map(({ label }, index) => {
          const { left, top } = modules[index];
          const middle = left + CARD.width / 2;
          const own = texts.find((text) => {
            const isNear = Math.abs((text.left + text.right) / 2 - middle) < 4;
            return text.label === label && isNear && text.top > top;
          });
          assert.ok(own, `${place}: no ${label}`);
          return { box: getLetterBoxFromDrawnText(own), left, top };
        });
        labels.forEach(({ box, left, top }) => {
          assert.ok(box.left >= left, `${place}: left`);
          assert.ok(box.right <= left + CARD.width, `${place}: right`);
          assert.ok(box.top >= top, `${place}: top`);
          assert.ok(box.bottom <= top + CARD.height, `${place}: bottom`);
        });
      });
    });
  });
});

test("the widest mark on a card stays above the card's label", () => {
  const themeName = "thickest-lines";
  const { ink, texts } = readFrame({ name: "default", frame: 38, themeName });
  const marks = getInk({ ink, name: "data-step-index" }).filter((mark) => {
    return mark.right - mark.left < CARD.width / 2;
  });
  assert.ok(marks.length >= INPUTS.default.steps.length);
  marks.forEach((mark) => {
    texts.forEach((text) => {
      const letters = getLetterBoxFromDrawnText(text);
      assert.equal(getOverlap(mark, letters), undefined, text.label);
    });
  });
});

themeNames.forEach((themeName) => {
  test(`the preview's words keep apart inside the panel under ${themeName}`, () => {
    (["default", "dense", "changed"] as const).forEach((name) => {
      const { texts } = readFrame({ name, frame: 150, themeName });
      const { inputLabel, inputValue, outputLabel, outputValue } =
        INPUTS[name].preview;
      const words = texts
        .filter(({ y, label }) => {
          return y > PANEL.top && label.trim() !== "";
        })
        .map(getLetterBoxFromDrawnText);
      const expected = [inputLabel, inputValue, outputLabel, outputValue];
      assert.equal(
        words.length,
        expected.filter((word) => {
          return word.trim() !== "";
        }).length,
        name,
      );
      words.forEach((word, index) => {
        assert.ok(word.left >= PANEL.left && word.right <= PANEL.right, name);
        assert.ok(word.top >= PANEL.top && word.bottom <= PANEL.bottom, name);
        words.slice(index + 1).forEach((other) => {
          assert.equal(getOverlap(word, other), undefined, name);
        });
      });
    });
  });
});

["figtree-studio", "inter-studio"].forEach((themeId) => {
  test(`the widest preview values fit at every large type step under ${themeId}`, () => {
    [30, 36, 40, 96].forEach((size) => {
      const source = getSourceWithThemePatch(themeId, {
        fontSizes: { xs: `${size}px` },
      });
      ["W", "@"].forEach((letter) => {
        const value = letter.repeat(30);
        const { preview } = INPUTS.default;
        const input = {
          ...INPUTS.default,
          preview: { ...preview, inputValue: value, outputValue: value },
        };
        const request = {
          preset: "pipeline-step-splice" as const,
          schemaVersion: 1 as const,
          input,
        };
        const { ok, issues } = getRenderedTextFitReport({
          request,
          outerSource: source,
          frames: [150],
        });
        const place = `${letter} at ${size}`;
        assert.ok(ok, `${place}: ${JSON.stringify(issues)}`);
        const { texts } = getDrawnStockPaintFromMarkup(
          drawStock(request, source, 150),
        );
        const drawn = texts.filter(propEq("label", value));
        assert.equal(drawn.length, 2, place);
        drawn.forEach(({ left, right }) => {
          assert.ok(left >= PANEL.left && right <= PANEL.right, place);
        });
      });
    });
  });
});
