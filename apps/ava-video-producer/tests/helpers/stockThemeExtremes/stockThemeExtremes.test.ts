import assert from "node:assert/strict";
import test from "node:test";
import { makeResolvedVideoThemeFromSource } from "../../../src/videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import {
  makeStockTextExtremes,
  makeVideoThemeSourceFromStockThemeExtreme,
  STOCK_THEME_EXTREMES,
  type StockThemeExtreme,
} from "./stockThemeExtremes";

const ROWS: readonly StockThemeExtreme[] = [
  ...STOCK_THEME_EXTREMES,
  ...makeStockTextExtremes({ fontSizeSteps: ["28"], textRoles: ["label"] }),
];

/** Every token a preset reads under one extreme, as comparable text. */
function _getResolvedTokens(extreme: Readonly<StockThemeExtreme>): string {
  return JSON.stringify(
    makeResolvedVideoThemeFromSource(
      makeVideoThemeSourceFromStockThemeExtreme({
        extreme,
        presetId: "vaccination-session-balance",
      }),
    ),
  );
}

test("every extreme but Classic's own loop fade gives a preset different tokens", () => {
  const classic = _getResolvedTokens({
    name: "classic",
    themeId: "classic",
    patches: [],
  });
  assert.deepEqual(
    ROWS.filter((extreme) => {
      return _getResolvedTokens(extreme) === classic;
    }).map(({ name }) => {
      return name;
    }),
    ["loop-fade-12"],
  );
});

test("no two extremes share a name or the tokens they give", () => {
  const names = ROWS.map(({ name }) => {
    return name;
  });
  assert.equal(new Set(names).size, ROWS.length);
  assert.equal(new Set(ROWS.map(_getResolvedTokens)).size, ROWS.length);
});
