import assert from "node:assert/strict";
import test from "node:test";
import { propEq } from "@avandar/utils";
import { getDrawnStockPaintFromMarkup } from "../../../../../tests/helpers/getDrawnStockPaintFromMarkup/getDrawnStockPaintFromMarkup";
import { listFaintWords } from "../../GroupedValuePicker/__tests__/getWordContrastsFromMarkup";
import { listWordClashes } from "../../GroupedValuePicker/__tests__/listWordClashes";
import { INK_THEMES } from "../../GroupedValuePicker/__tests__/makeCardStage";
import { getPaintedContrast } from "../../PrivateCaseConversation/__tests__/getPaintedContrast";
import {
  getPaintedInkFromMarkup,
  type Ink,
} from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import { getQuarterFrames } from "../../PrivateCaseConversation/__tests__/makePresetStage";
import { drawService, SERVICE_INPUTS, serviceStage } from "./serviceStage";

const { getTheme, paintThemes } = serviceStage;

(["default", "dense", "changed", "fourLast"] as const).forEach((name) => {
  test(`no words run into words, marks or the edge in any theme: ${name}`, () => {
    paintThemes.forEach((themeName) => {
      [12, 55, 90, 146].forEach((frame) => {
        const markup = drawService({
          frame,
          input: SERVICE_INPUTS[name],
          themeName,
        });
        const where = `${name} ${themeName} f${frame}`;
        assert.deepEqual(listWordClashes({ markup }), [], where);
      });
    });
  });
});

test("no line runs through a part's name while the part moves", () => {
  ["classic", "clear-cards", "thickest-lines"].forEach((themeName) => {
    getQuarterFrames({ from: 64, to: 127 }).forEach((frame) => {
      const markup = drawService({ frame, themeName });
      const where = `${themeName} f${frame}`;
      assert.deepEqual(listWordClashes({ markup }), [], where);
    });
  });
});

test("every word is readable on its own ground in any theme", () => {
  INK_THEMES.forEach((themeName) => {
    const { ground } = getTheme(themeName).semantic.color;
    [12, 63, 95, 146].forEach((frame) => {
      const markup = drawService({ frame, themeName });
      const where = `${themeName} f${frame}`;
      assert.deepEqual(listFaintWords({ markup, ground }), [], where);
    });
  });
});

test("the empty slot and the old part never stand out more than the new part", () => {
  INK_THEMES.forEach((themeName) => {
    const { ground } = getTheme(themeName).semantic.color;
    const ink = getPaintedInkFromMarkup(drawService({ frame: 146, themeName }));
    const getStrength = (pieces: Ink[]): number => {
      return Math.max(
        ...pieces.map(({ color, opacity }) => {
          return getPaintedContrast({ fill: color, opacity, ground });
        }),
      );
    };
    // The outline is every piece that is thin one way.
    const outline = ink.filter(({ left, right, top, bottom }) => {
      return Math.min(right - left, bottom - top) < 10;
    });
    const strength = getStrength(
      outline.filter((piece) => {
        return piece.data["data-replacement"] !== undefined;
      }),
    );
    const removed = getStrength(
      outline.filter((piece) => {
        return piece.data["data-service-part"] === "old";
      }),
    );
    const socket = getStrength(
      outline.filter(({ data }) => {
        return data["data-connector"] !== undefined;
      }),
    );
    assert.ok(removed <= strength + 0.01, `${themeName} ${removed}`);
    assert.ok(socket <= strength + 0.01, `${themeName} ${socket}`);
    assert.ok(socket > 1.2, `${themeName} ${socket}`);
  });
});

test("labels follow the theme's type scale as far as they have room", () => {
  const getSizes = (themeName: string) => {
    const { texts } = getDrawnStockPaintFromMarkup(
      drawService({ frame: 146, themeName }),
    );
    return [
      "Stable enclosure",
      "Maintainer",
      "Input unit",
      "Removed original",
    ].map((label) => {
      return texts.find(propEq("label", label))?.fontSize;
    });
  };
  assert.deepEqual(getSizes("classic"), [18, 16, 14, 14]);
  getSizes("classic-type-40-spaced-0").forEach((size) => {
    assert.ok(size && size >= 14, `${size}`);
  });
});
