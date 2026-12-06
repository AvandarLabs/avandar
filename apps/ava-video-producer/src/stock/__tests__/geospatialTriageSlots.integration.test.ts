import assert from "node:assert/strict";
import test from "node:test";
import { makeResolvedVideoThemeFromSource } from "../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import { getChartSource } from "./chartSlots.fixtures";

test("geospatial neighboring text reserves every anchored finite count state", async () => {
  const { getGeospatialRawSlot, withGeospatialTextClearance } =
    await import("../presets/geospatial/geospatialTextSlots");
  const { getStockTextLayoutFromSlot } =
    await import("../contracts/stockTextLayout/getStockTextLayoutFromSlot");
  const theme = makeResolvedVideoThemeFromSource(getChartSource());
  const count = getGeospatialRawSlot(theme, {
    item: "geospatial",
    slotId: "count",
    fieldPath: ["rows"],
    text: "1",
    envelopeTexts: ["888"],
    x: 0,
    y: 20,
    width: 100,
  });
  const label = getGeospatialRawSlot(theme, {
    item: "geospatial",
    slotId: "label",
    fieldPath: ["labels", "total"],
    text: "Label",
    x: 20,
    y: 20,
    width: 100,
  });
  const slots = withGeospatialTextClearance(
    [count, label],
    [{ slotId: "label", left: ["count"] }],
  );
  assert.equal(getStockTextLayoutFromSlot(slots[1]).ok, false);
});
