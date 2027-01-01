import assert from "node:assert/strict";
import test from "node:test";
import { makeResolvedVideoThemeFromSource } from "../../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import {
  BUILT_IN_VIDEO_THEMES,
  DEFAULT_VIDEO_THEME_SOURCE,
} from "../../../videoTheme/makeVideoThemeLibraryFromDocuments/makeVideoThemeLibraryFromDocuments";
import { getStockTextLayoutFromSlot } from "./getStockTextLayoutFromSlot";
import type { StockTextLayout, WrappedTextSlot } from "./stockTextLayout.types";

const THEME_IDS = Array.from(BUILT_IN_VIDEO_THEMES.keys());

function _makeSlot({
  themeId,
  ...changes
}: Partial<WrappedTextSlot> & { themeId: string }): WrappedTextSlot {
  const theme = makeResolvedVideoThemeFromSource({
    ...DEFAULT_VIDEO_THEME_SOURCE,
    themeId,
  });
  return {
    item: "test",
    slotId: "label",
    fieldPath: ["label"],
    tokenPath: "text.graphic.data",
    role: theme.semantic.text.graphic.data,
    text: "Two short words",
    fontSize: 18,
    x: 100,
    y: 100,
    width: 90,
    maxLines: 4,
    ...changes,
  };
}

function _getLayout(slot: WrappedTextSlot): StockTextLayout {
  const result = getStockTextLayoutFromSlot(slot);
  assert.ok(result.ok, JSON.stringify(result));
  return result.value;
}

/** The painted lines, which are what a second look must not work out again. */
function _getLines(slot: WrappedTextSlot): unknown {
  const layout = _getLayout(slot);
  return layout.profile === "classic" ? layout.lines : layout.layout;
}

THEME_IDS.forEach((themeId) => {
  test(`equal ${themeId} slots share one layout, and each names its own slot`, () => {
    const slot = _makeSlot({ themeId });
    const lines = _getLines(slot);
    const other = _makeSlot({ themeId });
    assert.equal(_getLines(other), lines);
    assert.ok(Object.isFrozen(lines));
    assert.equal(_getLayout(other).slot, other);
  });

  test(`a ${themeId} slot that differs in any way gets its own layout`, () => {
    const getPaint = (change: Partial<WrappedTextSlot>) => {
      const slot = _makeSlot({ themeId, ...change });
      return [_getLines(slot), _getLayout(slot).height];
    };
    const base = getPaint({});
    const changes: ReadonlyArray<Partial<WrappedTextSlot>> = [
      { text: "Two other words" },
      { width: 400 },
      { fontSize: 24, width: 200 },
    ];
    changes.forEach((change) => {
      assert.notDeepEqual(getPaint(change), base, JSON.stringify(change));
    });
    const refused = getStockTextLayoutFromSlot(
      _makeSlot({ themeId, maxLines: 1 }),
    );
    assert.equal(refused.ok, false);
  });

  test(`a ${themeId} slot without a finite size is refused every time`, () => {
    // JSON writes all of these as null, like the width that comes last.
    [Infinity, NaN, -Infinity].forEach((width) => {
      const result = getStockTextLayoutFromSlot(_makeSlot({ themeId, width }));
      assert.equal(result.ok, false, String(width));
    });
    assert.ok(getStockTextLayoutFromSlot(_makeSlot({ themeId })).ok);
  });
});
