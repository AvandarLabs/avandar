import assert from "node:assert/strict";
import test from "node:test";
import { makeResolvedVideoThemeFromSource } from "../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import { getStockTextLayoutFromSlot } from "../contracts/stockTextLayout/getStockTextLayoutFromSlot";
import { getInterfaceTextSlot } from "../presets/legacy/getInterfaceTextSlot";
import { getInterfaceTextSlotsWithClearance } from "../presets/legacy/getInterfaceTextSlotsWithClearance";
import { getInterfaceSource } from "./interfaceSlots.fixtures";

function _getSlot(id: string, font: string, y: number) {
  return getInterfaceTextSlot({
    item: "interface-clearance-test",
    slotId: id,
    fieldPath: [id],
    theme: makeResolvedVideoThemeFromSource(getInterfaceSource(font)),
    roleName: "body",
    text: "Ag",
    x: 50,
    y,
    width: 300,
    availableBounds: { x: 0, y: 0, width: 400, height: 300 },
  });
}

test("neighbor clearance uses actual glyph ascenders rather than only baselines", () => {
  const target = _getSlot("target", "figtreeStudio", 100);
  const neighbor = { ..._getSlot("neighbor", "inter", 110), fontSize: 40 };
  const [checked] = getInterfaceTextSlotsWithClearance(
    [target, neighbor],
    [{ slotId: "target", below: ["neighbor"] }],
  );
  assert.deepEqual([checked.x, checked.y], [50, 100]);
  assert.ok(checked.availableBounds!.height < 100);
  const result = getStockTextLayoutFromSlot(checked);
  assert.equal(result.ok, false);
  if (!result.ok) {
    assert.ok(
      result.issues.some((issue) => {
        return issue.reason === "height-overflow";
      }),
    );
  }
});

test("generic targets explicitly reject uncertified legacy neighbor ink", () => {
  const [checked] = getInterfaceTextSlotsWithClearance(
    [
      _getSlot("target", "figtreeStudio", 100),
      _getSlot("neighbor", "arial", 160),
    ],
    [{ slotId: "target", below: ["neighbor"] }],
  );
  const result = getStockTextLayoutFromSlot(checked);
  assert.equal(result.ok, false);
  if (!result.ok) {
    assert.equal(result.issues[0].reason, "unsupported-geometry");
    assert.equal(result.issues[0].field, "legacy-neighbor");
    assert.deepEqual(result.issues[0].relatedSlots, [
      {
        item: "interface-clearance-test",
        slotId: "neighbor",
        fieldPath: ["neighbor"],
        tokenPath: "text.graphic.body",
      },
    ]);
  }
});

test("classic targets preserve their policy with generic or classic neighbors", () => {
  for (const font of ["arial", "inter"]) {
    const target = _getSlot("target", "arial", 100);
    const [checked] = getInterfaceTextSlotsWithClearance(
      [target, _getSlot("neighbor", font, 110)],
      [{ slotId: "target", below: ["neighbor"] }],
    );
    assert.deepEqual(checked, target);
    assert.equal(getStockTextLayoutFromSlot(checked).ok, true);
  }
});
