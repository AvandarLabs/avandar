import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { getTextBoundsFromRun } from "../../textMetrics/getTextBoundsFromRun";
import { getUnionFromBounds } from "../../textMetrics/getUnionFromBounds";
import { makeResolvedVideoThemeFromSource } from "../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import { VideoThemeProvider } from "../../videoTheme/VideoThemeProvider/VideoThemeProvider";
import { getStockTextLayoutFromSlot } from "../contracts/stockTextLayout/getStockTextLayoutFromSlot";
import { FitText } from "../primitives/FitText/FitText";
import { getFittedStockTextLayout } from "../primitives/FitText/wrapTextToLines";
import { getChartSource } from "./chartSlots.fixtures";
import {
  GEOSPATIAL_REGISTRATION_PRESET,
  createRegistrationFitOptions,
  createRegistrationWrappedSlot,
} from "./geospatialSlots.fixtures";
import type {
  StockTextLayout,
  WrappedTextSlot,
} from "../contracts/stockTextLayout/stockTextLayout.types";

type GenericLayout = Extract<StockTextLayout, { profile: "generic" }>["layout"];

function _buildStrokedExpectedBounds({
  slot,
  layout,
}: Readonly<{
  slot: WrappedTextSlot & { fontSize: 16 };
  layout: GenericLayout;
}>) {
  const first = layout.lines[0].baseline;
  return getUnionFromBounds(
    layout.lines.map((line) => {
      const bound = getTextBoundsFromRun({
        run: line.run,
        anchor: "end",
        baseline: slot.y + line.baseline - first,
      });
      return {
        ...bound,
        xMin: bound.xMin + slot.x - 1,
        xMax: bound.xMax + slot.x + 1,
        yMin: bound.yMin - 1,
        yMax: bound.yMax + 1,
        width: bound.width + 2,
        height: bound.height + 2,
      };
    }),
  )!;
}

test("wrapped slot actual bounds include later line ink and checked drawing uses the same rectangle", () => {
  const slot = createRegistrationWrappedSlot();
  const invalid = {
    ...slot,
    text: "One two three four five six seven",
    x: 40,
    y: 34,
    anchor: "start" as const,
    width: 70,
    maxLines: 6,
    availableBounds: { x: 40, y: 0, width: 70, height: 35 },
  };
  const result = getStockTextLayoutFromSlot(invalid);
  assert.equal(result.ok, false);
  if (!result.ok) {
    assert.ok(
      result.issues.some((issue) => {
        return (
          issue.reason === "height-overflow" &&
          issue.field === "availableBounds"
        );
      }),
    );
  }
  assert.throws(() => {
    return getFittedStockTextLayout(createRegistrationFitOptions(invalid));
  }, /copy.context: height-overflow/u);
});

test("full wrapped contexts reject stale source geometry and role while identity-only contexts retain compatibility", () => {
  const slot = createRegistrationWrappedSlot();
  const options = createRegistrationFitOptions(slot);
  [
    { text: "Changed" },
    { x: 401 },
    { y: 201 },
    { width: 86 },
    { fontSize: 18 as const },
    { maxLines: 5 },
    { anchor: "middle" as const },
    { normalizeWhitespace: false },
    { breakLongWords: false },
    { role: { ...slot.role, letterSpacing: 0.03 } },
    { role: { ...slot.role, textTransform: "uppercase" as const } },
    { role: { ...slot.role, fontVariantNumeric: "tabular-nums" as const } },
  ].forEach((stale) => {
    assert.throws(() => {
      return getFittedStockTextLayout({ ...options, ...stale });
    }, /copy.context: invalid-input slotContext/);
  });
  assert.doesNotThrow(() => {
    // Object.fromEntries widens keys. Cast preserves role type for key order.
    const reversedRole = Object.fromEntries(
      Object.entries(slot.role).reverse(),
    ) as typeof slot.role;
    return getFittedStockTextLayout({ ...options, role: reversedRole });
  });
  assert.doesNotThrow(() => {
    return getFittedStockTextLayout({
      ...options,
      text: "Changed",
      slotContext: {
        item: slot.item,
        slotId: slot.slotId,
        fieldPath: slot.fieldPath,
        tokenPath: slot.tokenPath,
      },
    });
  });
});

function _assertFittedBaselinePositions({
  slot,
  layout,
}: Readonly<{
  slot: WrappedTextSlot & { fontSize: 16 };
  layout: GenericLayout;
}>): void {
  const first = layout.lines[0].baseline;
  const markup = renderToStaticMarkup(
    createElement(VideoThemeProvider, {
      source: getChartSource(),
      element: "none",
      children: createElement(FitText, {
        ...createRegistrationFitOptions(slot),
      }),
    }),
  );
  assert.deepEqual(
    [
      ...new Set(
        [...markup.matchAll(/<tspan[^>]* y="([^"]+)"/g)].map((entry) => {
          return Number(entry[1]);
        }),
      ),
    ],
    layout.lines.map((line) => {
      return slot.y + line.baseline - first;
    }),
  );
}

test("all wrapped lines retain their first-baseline placement anchor and round-stroke clearance", () => {
  const original = createRegistrationWrappedSlot();
  const slot = { ...original, role: { ...original.role, strokeWidth: 2 } };
  const measured = getStockTextLayoutFromSlot(slot);
  assert.ok(measured.ok && measured.value.profile === "generic");
  const layout = measured.value.layout;
  assert.ok(layout.lines.length > 1);
  const expected = _buildStrokedExpectedBounds({ slot, layout });
  const bad = {
    ...slot,
    availableBounds: {
      x: expected.xMin,
      y: expected.yMin,
      width: expected.width,
      height: expected.height - 0.015625,
    },
  };
  const rejected = getStockTextLayoutFromSlot(bad);
  assert.ok(!rejected.ok);
  assert.equal(rejected.issues[0].reason, "height-overflow");
  assert.equal(rejected.issues[0].requiredLines, layout.lines.length);
  assert.deepEqual(rejected.issues[0].requiredBounds, expected);
  assert.throws(() => {
    return getFittedStockTextLayout(createRegistrationFitOptions(bad));
  }, /copy.context: height-overflow/);
  const exact = {
    ...slot,
    availableBounds: {
      x: expected.xMin,
      y: expected.yMin,
      width: expected.width,
      height: expected.height,
    },
  };
  assert.equal(getStockTextLayoutFromSlot(exact).ok, true);
  _assertFittedBaselinePositions({
    slot: { ...exact, role: original.role },
    layout,
  });
});

test("wrapped generic mixed-neighbor failures retain the related source identity and classic ignores the guard", () => {
  const slot = createRegistrationWrappedSlot();
  const neighbor = {
    item: GEOSPATIAL_REGISTRATION_PRESET,
    slotId: "legacy.neighbor",
    fieldPath: ["copy", "before"],
    tokenPath: "text.graphic.data",
  };
  const guarded = {
    ...slot,
    unsupportedGeometry: "legacy-neighbor" as const,
    unsupportedNeighbors: [neighbor],
  };
  const result = getStockTextLayoutFromSlot(guarded);
  assert.ok(!result.ok);
  assert.equal(result.issues[0].reason, "unsupported-geometry");
  assert.deepEqual(result.issues[0].relatedSlots, [neighbor]);
  assert.equal(
    getStockTextLayoutFromSlot({
      ...guarded,
      role: makeResolvedVideoThemeFromSource(getChartSource("arial")).semantic
        .text.graphic.data,
      availableBounds: { x: 0, y: 0, width: 1, height: 1 },
    }).ok,
    true,
  );
});
