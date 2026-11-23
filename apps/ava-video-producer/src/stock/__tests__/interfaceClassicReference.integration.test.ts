import assert from "node:assert/strict";
import test from "node:test";
import { makeResolvedVideoThemeFromSource } from "../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import { getStockTextLayoutFromSlot } from "../contracts/stockTextLayout/getStockTextLayoutFromSlot";
import { getChartTextSlot } from "../presets/legacy/getChartTextSlot";
import { getChartSource } from "./chartSlots.fixtures";

function _getSlot(font = "arial") {
  return getChartTextSlot({
    item: "dot-matrix",
    slotId: "groups.0.legend",
    fieldPath: ["groups", 0, "label"],
    theme: makeResolvedVideoThemeFromSource(getChartSource(font)),
    roleName: "body",
    text: "25 WWWWWWWW",
    x: 94,
    y: 498,
    width: 173,
    classicReference: { fontId: "arial", fontSize: 17, width: 124 },
    classicValidation: { policy: "target", text: "WWWWWWWW" },
  });
}

test("frozen label width is independent of the joined painted geometry", () => {
  const result = getStockTextLayoutFromSlot(_getSlot());
  assert.equal(result.ok, false);
  if (!result.ok) {
    assert.equal(result.issues[0].availableWidth, 124);
    assert.equal(result.issues[0].requiredWidth, 136);
  }
  assert.equal(
    getStockTextLayoutFromSlot({
      ..._getSlot(),
      classicValidation: { policy: "target" as const, text: "WWWWWWW" },
    }).ok,
    true,
  );
});

test("generic ignores frozen classic width and target text", () => {
  assert.equal(
    getStockTextLayoutFromSlot({ ..._getSlot("inter"), width: 210 }).ok,
    true,
  );
});

for (const width of [0, -1, NaN, Infinity]) {
  test(`invalid frozen reference width ${width} is explicit`, () => {
    const slot = _getSlot();
    const result = getStockTextLayoutFromSlot({
      ...slot,
      classicReference: { ...slot.classicReference!, width },
    });
    assert.equal(result.ok, false);
    if (!result.ok) {
      assert.equal(result.issues[0].reason, "invalid-input");
      assert.equal(result.issues[0].field, "classicReference");
    }
  });
}
