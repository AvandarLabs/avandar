import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { makeResolvedVideoThemeFromSource } from "../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import { DEFAULT_VIDEO_THEME_SOURCE } from "../../videoTheme/makeVideoThemeLibraryFromDocuments/makeVideoThemeLibraryFromDocuments";
import { VideoThemeProvider } from "../../videoTheme/VideoThemeProvider/VideoThemeProvider";
import { getScopedVideoThemeSource } from "../../videoTheme/VideoThemeScope/getScopedVideoThemeSource/getScopedVideoThemeSource";
import { getStockTextLayoutFromSlot } from "../contracts/stockTextLayout/getStockTextLayoutFromSlot";
import { Text } from "../graphics-common/Text";
import {
  createSharedHeaderSource,
  createSharedHeaderTheme,
  createSharedPillSlot,
  renderSharedPill,
} from "./sharedHeaderText.fixtures";
import type { SingleLineTextSlot } from "../contracts/stockTextLayout/stockTextLayout.types";

function _createStrokedPillSource() {
  return getScopedVideoThemeSource({
    outer: createSharedHeaderSource(),
    inner: {
      patches: [
        {
          other: {
            video: {
              atomic: { strokeWidth: { counterexample: 2 } },
              semantic: {
                text: {
                  graphic: {
                    pill: { stroke: "$atomic.strokeWidth.counterexample" },
                  },
                },
              },
            },
          },
        },
      ],
    },
  });
}

function _createRoughBoxSource(outer = createSharedHeaderSource()) {
  return getScopedVideoThemeSource({
    outer,
    inner: {
      patches: [
        {
          other: {
            video: { semantic: { sketch: { box: "$sketch.profile.rough" } } },
          },
        },
      ],
    },
  });
}

test("raw text refuses stale single-line context instead of painting a different measured run", () => {
  const source = createSharedHeaderSource();
  const slot = createSharedPillSlot(createSharedHeaderTheme(), "Ag");
  for (const change of [
    { children: "Stale" },
    { x: slot.x + 1 },
    { y: slot.y + 1 },
    { fittedSize: 14 },
    { anchor: "start" as const },
    { role: "eyebrow" as const },
  ]) {
    assert.throws(() => {
      return renderToStaticMarkup(
        createElement(VideoThemeProvider, {
          source,
          element: "none",
          children: createElement(Text, {
            role: "pill",
            x: slot.x,
            y: slot.y,
            anchor: "middle",
            children: "Ag",
            slotContext: slot,
            ...change,
          }),
        }),
      );
    }, /graphic\/pill.*slotContext/);
  }
});

test("Pill rechecks same-center narrower rectangles with the supplied stable identity", () => {
  const context = {
    ...createSharedPillSlot(createSharedHeaderTheme(), "Longish"),
    item: "fixture",
    slotId: "tag.count",
    fieldPath: ["count"],
  };
  assert.throws(() => {
    return renderSharedPill(createSharedHeaderSource(), {
      x: 170,
      y: 45,
      width: 10,
      text: "Longish",
      slotContext: context,
    });
  }, /fixture\/tag.count: word-overflow/);
});

test("Pill rechecks changed component height even when center and baseline stay identical", () => {
  const source = getScopedVideoThemeSource({
    outer: createSharedHeaderSource(),
    inner: {
      patches: [{ components: { Pill: { defaultProps: { height: 12 } } } }],
    },
  });
  const context = {
    ...createSharedPillSlot(createSharedHeaderTheme(), "Ag"),
    item: "fixture",
    slotId: "tag.count",
    fieldPath: ["count"],
  };
  assert.throws(() => {
    return renderSharedPill(source, {
      x: 100,
      y: 54,
      width: 150,
      text: "Ag",
      slotContext: context,
    });
  }, /fixture\/tag.count: height-overflow/);
});

test("generic Pill explicitly rejects unverified rough inner geometry with stable context", () => {
  const theme = createSharedHeaderTheme();
  theme.semantic = {
    ...theme.semantic,
    sketch: {
      ...theme.semantic.sketch,
      box: { roughness: 2, randomness: 2, bowing: 1, seed: 1 },
    },
  };
  const slot = {
    ...createSharedPillSlot(theme, "Ag"),
    item: "fixture",
    slotId: "tag.count",
    fieldPath: ["count"],
  };
  const result = getStockTextLayoutFromSlot(slot);
  assert.ok(!result.ok);
  assert.equal(result.issues[0].reason, "unsupported-geometry");
  assert.equal(result.issues[0].field, "sketch.box");
  assert.equal(result.issues[0].item, "fixture");
  assert.equal(result.issues[0].slotId, "tag.count");
  assert.deepEqual(result.issues[0].fieldPath, ["count"]);
});

test("acute-corner text uses a measured round stroke join instead of default miters", () => {
  const source = _createStrokedPillSource();
  const theme = makeResolvedVideoThemeFromSource(source);
  const slot: SingleLineTextSlot = {
    ...createSharedPillSlot(theme, "#"),
    x: 0,
    y: 100,
    anchor: "start",
    width: 100,
    height: 200,
    availableBounds: { x: -1, y: 0, width: 100, height: 200 },
  };
  const result = getStockTextLayoutFromSlot(slot);
  assert.ok(result.ok);
  const markup = renderToStaticMarkup(
    createElement(VideoThemeProvider, {
      source,
      element: "none",
      children: createElement(Text, {
        role: "pill",
        x: 0,
        y: 100,
        children: "#",
        slotContext: slot,
      }),
    }),
  );
  // Figtree's default miter crosses x=-1.0230096874093535.
  // Round joins stay within x=-1.
  assert.match(markup, /stroke-linejoin:round/);
  const tooNarrow = getStockTextLayoutFromSlot({
    ...slot,
    availableBounds: { x: -0.99, y: 0, width: 100, height: 200 },
  });
  assert.ok(!tooNarrow.ok);
  assert.equal(tooNarrow.issues[0].reason, "word-overflow");
  assert.equal(tooNarrow.issues[0].field, "availableBounds");
});

test("a stale smooth Pill context cannot bypass the current rough-geometry rejection", () => {
  const source = _createRoughBoxSource();
  const context = {
    ...createSharedPillSlot(createSharedHeaderTheme(), "Ag"),
    item: "fixture",
    slotId: "tag.count",
    fieldPath: ["count"],
  };
  assert.throws(() => {
    return renderSharedPill(source, {
      x: 100,
      y: 45,
      width: 150,
      text: "Ag",
      slotContext: context,
    });
  }, /fixture\/tag.count: unsupported-geometry/);
});

test("classic rough Pill preserves its exact pre-fix serialized markup", () => {
  const source = _createRoughBoxSource(DEFAULT_VIDEO_THEME_SOURCE);
  const markup = renderSharedPill(source, {
    x: 100,
    y: 45,
    width: 150,
    text: "Ag",
  });
  assert.equal(markup.length, 1688);
  assert.equal(
    createHash("sha256").update(markup).digest("hex"),
    "5c1b5cd78d069daca2c02c7a29b9ab1e82431e5bef7ca34181d8014a52c8d918",
  );
});
