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

test("single-line and wrapped motion-curve refusals with an explicit field name the curve in their message", () => {
  (["single-line", "wrap"] as const).forEach((policy) => {
    const geometry = {
      ...common,
      unsupportedGeometry: "scale-arrive" as const,
      unsupportedGeometryField: "motion.travel.easing",
    };
    const slot =
      policy === "single-line"
        ? { ...geometry, policy }
        : { ...geometry, maxLines: 1 };
    const result = getStockTextLayoutFromSlot(slot);
    assert.ok(!result.ok);
    assert.deepEqual(
      result.issues.map(({ reason, message }) => {
        return [reason, message];
      }),
      [
        [
          "unsupported-geometry",
          "Motion curve motion.travel.easing can leave the 0 to 1 range, so this moving text cannot be checked. Use a curve that stays between 0 and 1.",
        ],
      ],
    );
  });
});

test("single-line and wrapped motion-curve refusals without a field keep no message", () => {
  (["single-line", "wrap"] as const).forEach((policy) => {
    const geometry = {
      ...common,
      unsupportedGeometry: "scale-arrive" as const,
    };
    const slot =
      policy === "single-line"
        ? { ...geometry, policy }
        : { ...geometry, maxLines: 1 };
    const result = getStockTextLayoutFromSlot(slot);
    assert.ok(!result.ok);
    assert.equal(result.issues[0].message, undefined);
  });
});
