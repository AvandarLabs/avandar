import assert from "node:assert/strict";
import test from "node:test";
import { prop } from "@avandar/utils";
import { getDrawnStockPaintFromMarkup } from "../../../../../tests/helpers/getDrawnStockPaintFromMarkup/getDrawnStockPaintFromMarkup";
import { listFaintWords } from "../../GroupedValuePicker/__tests__/getWordContrastsFromMarkup";
import { listWordClashes } from "../../GroupedValuePicker/__tests__/listWordClashes";
import { INK_THEMES } from "../../GroupedValuePicker/__tests__/makeCardStage";
import { isInside } from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import { makePresetStage } from "../../PrivateCaseConversation/__tests__/makePresetStage";
import { ProseMeasurementLedger } from "../ProseMeasurementLedger";
import { inputSchema, type Input } from "../ProseMeasurementLedger.schema";
import { ProseSemanticRoles } from "../ProseSemanticRoles";
import { SENTENCE_FONT_SIZE } from "../sentenceLayout";
import {
  getCard,
  getCardTexts,
  getContent,
  getTexts,
  LEDGER_INPUTS,
  LEDGER_NAMES,
  ledgerStage,
} from "./ledgerStage";

const { drawShot, getMarkedInk, getTheme, paintThemes } = ledgerStage;
const FRAME = { left: 24, top: 16, right: 936, bottom: 592 };

LEDGER_NAMES.forEach((name) => {
  test(`no words run into words, lines or edges: ${name}`, () => {
    const input = LEDGER_INPUTS[name];
    const sentence = input.fragments.map(prop("text")).join("");
    paintThemes.forEach((themeName) => {
      [28, 52, 57, 66, 86, 101, 114].forEach((frame) => {
        const shot = { frame, input, themeName };
        const where = `${name} ${themeName} f${frame}`;
        const clashes = listWordClashes({ markup: drawShot(shot) }).filter(
          (clash) => {
            // A card on its way covers the edges of the empty fields, and the
            // marks between the lines of the sentence have their own test.
            const isLine = clash.includes("runs into a line");
            const isSentence = clash.startsWith(`"${sentence}"`);
            return !isLine || (!isSentence && [28, 101, 114].includes(frame));
          },
        );
        assert.deepEqual(clashes, [], where);
        getTexts(shot).forEach((text) => {
          assert.ok(isInside(text, FRAME), `${where} ${text.label}`);
        });
      });
      ProseSemanticRoles.values.forEach((role) => {
        const shot = { frame: 113, input, themeName, role };
        const card = getCard(shot)!;
        getCardTexts(shot).forEach((text) => {
          assert.ok(isInside(text, card), `${name} ${themeName} ${role}`);
        });
      });
    });
  });
});

test("the short values are large and the number is the largest", () => {
  ["classic", "avandar", "figtree-studio", "inter-studio"].forEach(
    (themeName) => {
      const { default: input } = LEDGER_INPUTS;
      ProseSemanticRoles.values.forEach((role) => {
        const text = getCardTexts({ frame: 113, input, themeName, role }).find(
          ({ label }) => {
            return label === getContent({ input, role });
          },
        )!;
        const least = role === "value" ? 24 : 18;
        assert.ok(text.size >= least, `${themeName} ${role} ${text.size}`);
      });
    },
  );
});

test("a number is never broken over two lines", () => {
  LEDGER_NAMES.forEach((name) => {
    const input = LEDGER_INPUTS[name];
    ["classic", "avandar", "figtree-studio", "inter-studio"].forEach(
      (themeName) => {
        const shot = { frame: 113, input, themeName, role: "value" } as const;
        const number = getCardTexts(shot).find(({ label }) => {
          return label === getContent({ input, role: "value" });
        })!;
        const height = number.bottom - number.top;
        assert.ok(height <= 1.35 * number.size, `${name} ${themeName}`);
      },
    );
  });
});

test("a theme's larger numbers still fit and its smaller ones are followed", () => {
  const stage = makePresetStage<Input>({
    presetId: "prose-measurement-ledger",
    Preset: ProseMeasurementLedger,
    inputSchema,
    themes: [14, 40, 96].map((size) => {
      return {
        name: `numbers-${size}`,
        themeId: "classic",
        patches: [{ fontSizes: { "6xl": `${size}px` } }],
      };
    }),
  });
  LEDGER_NAMES.forEach((name) => {
    [14, 40, 96].forEach((size) => {
      const input = LEDGER_INPUTS[name];
      const themeName = `numbers-${size}`;
      const markup = stage.draw({ frame: 150, input, themeName });
      assert.deepEqual(listWordClashes({ markup }), [], `${name} ${size}`);
    });
  });
});

test("every word is readable in any theme", () => {
  INK_THEMES.forEach((themeName) => {
    const { ground } = getTheme(themeName).semantic.color;
    (["default", "reordered"] as const).forEach((name) => {
      [28, 52, 69, 86, 114].forEach((frame) => {
        const markup = drawShot({
          frame,
          input: LEDGER_INPUTS[name],
          themeName,
        });
        const faint = listFaintWords({ markup, ground });
        assert.deepEqual(faint, [], `${name} ${themeName} f${frame}`);
      });
    });
  });
});

test("no mark touches a letter", () => {
  LEDGER_NAMES.forEach((name) => {
    const input = LEDGER_INPUTS[name];
    paintThemes.forEach((themeName) => {
      const shot = { frame: 52, input, themeName };
      const baselines = getDrawnStockPaintFromMarkup(
        drawShot(shot),
      ).texts.flatMap(({ lines }) => {
        return lines.map(({ baselineY = 0 }) => {
          return baselineY;
        });
      });
      getMarkedInk({ ...shot, name: "data-source-span" }).forEach((mark) => {
        baselines.forEach((baseline) => {
          const isUnder = mark.top >= baseline + 0.21 * SENTENCE_FONT_SIZE;
          const isOver = mark.bottom <= baseline - 0.785 * SENTENCE_FONT_SIZE;
          assert.ok(isUnder || isOver, `${name} ${themeName} ${baseline}`);
        });
      });
    });
  });
});
