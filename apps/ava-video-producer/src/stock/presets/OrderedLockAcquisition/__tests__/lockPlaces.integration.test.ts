import assert from "node:assert/strict";
import test from "node:test";
import { propEq } from "@avandar/utils";
import { getDrawnStockPaintFromMarkup } from "../../../../../tests/helpers/getDrawnStockPaintFromMarkup/getDrawnStockPaintFromMarkup";
import {
  getWordContrastsFromMarkup,
  listFaintWords,
} from "../../GroupedValuePicker/__tests__/getWordContrastsFromMarkup";
import { listWordClashes } from "../../GroupedValuePicker/__tests__/listWordClashes";
import { INK_THEMES } from "../../GroupedValuePicker/__tests__/makeCardStage";
import { isOverlapping } from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import { getQuarterFrames } from "../../PrivateCaseConversation/__tests__/makePresetStage";
import { drawLock, getLockInk, LOCK_INPUTS, lockStage } from "./lockStage";

const { getTheme, paintThemes } = lockStage;

const LINE_THEMES = [
  "classic",
  "avandar",
  "heavy-lines",
  "thickest-lines",
  "wildest-lines",
];
const MOVES = ["default", "secondLeads", "changed"] as const;

test("the tiles pass each other without touching", () => {
  LINE_THEMES.forEach((themeName) => {
    MOVES.forEach((name) => {
      const input = LOCK_INPUTS[name];
      getQuarterFrames({ from: 53, to: 89 }).forEach((frame) => {
        const tiles = getLockInk({
          input,
          frame,
          themeName,
          name: "data-request-resource",
        });
        const getKey = ({ data }: (typeof tiles)[number]): string => {
          return [
            data["data-request-operation"],
            data["data-request-resource"],
          ].join(" ");
        };
        const trays = getLockInk({
          input,
          frame,
          themeName,
          name: "data-lock-tray",
        });
        const clash = tiles.find((tile) => {
          return (
            tiles.some((other) => {
              return (
                getKey(tile) !== getKey(other) && isOverlapping(tile, other)
              );
            }) ||
            trays.some((tray) => {
              return isOverlapping(tile, tray);
            })
          );
        });
        const where = `${themeName} ${name} f${frame}`;
        assert.equal(clash && getKey(clash), undefined, where);
      });
    });
  });
});

test("a key never touches a tile, the other key or the other tray", () => {
  LINE_THEMES.forEach((themeName) => {
    MOVES.forEach((name) => {
      const input = LOCK_INPUTS[name];
      getQuarterFrames({ from: 90, to: 158 }).forEach((frame) => {
        const shot = { input, frame, themeName };
        const keys = getLockInk({ ...shot, name: "data-lock-key" });
        const tiles = getLockInk({ ...shot, name: "data-request-resource" });
        const trays = getLockInk({ ...shot, name: "data-lock-tray" });
        keys.forEach((key) => {
          const id = key.data["data-lock-key"];
          const others = [
            ...tiles,
            ...keys.filter(({ data }) => {
              return data["data-lock-key"] !== id;
            }),
            ...trays.filter(({ data }) => {
              return data["data-lock-tray"] !== id;
            }),
          ];
          const isStruck = others.some((other) => {
            return isOverlapping(key, other);
          });
          assert.ok(!isStruck, `${themeName} ${name} ${id} f${frame}`);
        });
      });
    });
  });
});

/** The themes whose fonts are not measured, so that they set any script. */
const ANY_SCRIPT_THEMES = paintThemes.filter((themeName) => {
  return !/avandar|studio/u.test(themeName);
});

(
  [
    { name: "default", themeNames: paintThemes },
    { name: "longNames", themeNames: paintThemes },
    { name: "changed", themeNames: paintThemes },
    { name: "dense", themeNames: ANY_SCRIPT_THEMES },
    { name: "minimum", themeNames: ANY_SCRIPT_THEMES },
  ] as const
).forEach(({ name, themeNames }) => {
  test(`no words run into words, keys, guides or the edge: ${name}`, () => {
    themeNames.forEach((themeName) => {
      [12, 44, 69, 89, 106, 157].forEach((frame) => {
        const markup = drawLock({
          frame,
          input: LOCK_INPUTS[name],
          themeName,
        });
        const isMark = ({ data }: { data: Record<string, string> }) => {
          return data["data-lock-key"] !== undefined;
        };
        const where = `${name} ${themeName} f${frame}`;
        assert.deepEqual(listWordClashes({ markup, isMark }), [], where);
      });
    });
  });
});

test("every word is readable on its own card in any theme", () => {
  INK_THEMES.forEach((themeName) => {
    const { ground } = getTheme(themeName).semantic.color;
    [12, 69, 106, 157].forEach((frame) => {
      const markup = drawLock({ frame, themeName });
      const where = `${themeName} f${frame}`;
      assert.deepEqual(listFaintWords({ markup, ground }), [], where);
    });
  });
});

test("the list of the first order never stands out more than its operation", () => {
  INK_THEMES.forEach((themeName) => {
    const { ground } = getTheme(themeName).semantic.color;
    const words = getWordContrastsFromMarkup({
      markup: drawLock({ frame: 89, themeName }),
      ground,
    });
    const operation = words.find(({ label }) => {
      return label === "Operation 1";
    });
    const listed = words.filter(({ label, left }) => {
      return left < 300 && ["a", "b"].includes(label);
    });
    assert.ok(operation);
    assert.equal(listed.length, 4);
    listed.forEach(({ contrast }) => {
      assert.ok(contrast <= operation.contrast + 0.01, themeName);
    });
  });
});

test("labels follow the theme's type scale as far as they have room", () => {
  const getSizes = (themeName: string) => {
    const { texts } = getDrawnStockPaintFromMarkup(
      drawLock({ frame: 157, themeName }),
    );
    return ["Operation 1", "Table A", "After"].map((label) => {
      return texts.find(propEq("label", label))?.fontSize;
    });
  };
  assert.deepEqual(getSizes("classic"), [18, 14, 14]);
  getSizes("classic-type-40-spaced-0").forEach((size) => {
    assert.ok(size && size >= 16, `${size}`);
  });
});
