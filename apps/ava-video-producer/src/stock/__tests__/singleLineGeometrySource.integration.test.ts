import assert from "node:assert/strict";
import test from "node:test";
import { makeResolvedVideoThemeFromSource } from "../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import { getStockTextLayoutFromSlot } from "../contracts/stockTextLayout/getStockTextLayoutFromSlot";
import { getChartSource } from "./chartSlots.fixtures";

const role =
  makeResolvedVideoThemeFromSource(getChartSource()).semantic.text.graphic.data;
const common = {
  item: "geometry-source",
  slotId: "values.0",
  fieldPath: ["values", 0],
  tokenPath: "text.graphic.data",
  text: "A",
  role,
  fontSize: 16,
  x: 0,
  y: 0,
  width: 200,
};

test("single-line and wrapped unsupported geometry forward the actual producer source", () => {
  (["single-line", "wrap"] as const).forEach((policy) => {
    const geometry = {
      ...common,
      unsupportedGeometry: "scale-arrive" as const,
      unsupportedGeometryField: "motion.tempo",
    };
    const slot =
      policy === "single-line"
        ? { ...geometry, policy }
        : { ...geometry, maxLines: 1 };
    const result = getStockTextLayoutFromSlot(slot);
    assert.ok(!result.ok);
    assert.deepEqual(
      result.issues.map((issue) => {
        return [issue.slotId, issue.reason, issue.field];
      }),
      [["values.0", "unsupported-geometry", "motion.tempo"]],
    );
  });
});

test("unset single-line and wrapped geometry sources retain all existing default mappings", () => {
  (
    [
      ["rough-pill", "sketch.box"],
      ["rough-shape", "sketch.shape"],
      ["rough-box", "sketch.box"],
      ["rough-edge", "components.Edge.sketch"],
      ["legacy-neighbor", "legacy-neighbor"],
      ["scale-arrive", "motion.entranceStyle"],
      ["text-effect", "text-effect"],
    ] as const
  ).forEach(([unsupportedGeometry, expected]) => {
    (["single-line", "wrap"] as const).forEach((policy) => {
      const geometry = { ...common, unsupportedGeometry };
      const slot =
        policy === "single-line"
          ? { ...geometry, policy }
          : { ...geometry, maxLines: 1 };
      const result = getStockTextLayoutFromSlot(slot);
      assert.ok(!result.ok);
      assert.equal(result.issues[0].field, expected);
      assert.equal(result.issues[0].reason, "unsupported-geometry");
    });
  });
});
