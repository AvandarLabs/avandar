import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { makeResolvedVideoThemeFromSource } from "../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import { DEFAULT_VIDEO_THEME_SOURCE } from "../../videoTheme/makeVideoThemeLibraryFromDocuments/makeVideoThemeLibraryFromDocuments";
import { VideoThemeProvider } from "../../videoTheme/VideoThemeProvider/VideoThemeProvider";
import { getStockTextLayoutFromSlot } from "../contracts/stockTextLayout/getStockTextLayoutFromSlot";
import { Caption } from "../graphics-common/Caption";
import { Eyebrow } from "../graphics-common/Eyebrow";
import {
  getCaptionTextSlot,
  getEyebrowTextSlot,
  getPillTextSlot,
} from "../graphics-common/getSharedGraphicTextSlots";
import { Pill } from "../graphics-common/Pill";
import { PaintMeasuredTextFitContext } from "../textFit/usePaintMeasuredTextFit";
import {
  createSharedHeaderSource,
  createSharedHeaderTheme,
  createSharedPillSlot,
} from "./sharedHeaderText.fixtures";
import type { SingleLineTextSlot } from "../contracts/stockTextLayout/stockTextLayout.types";

(
  [
    ["figtreeStudio", 64.55, 16.432, 61.95],
    ["inter", 64.72900390625, 16.94189453125, 62.18994140625],
    ["jetbrainsMono", 64.745, 15.6, 62.47],
  ] as const
).forEach(([fontId, baseline, advance, inkBaseline]) => {
  test(`${fontId} Pill centers measured capitals instead of using the classic offset`, () => {
    const markup = renderToStaticMarkup(
      createElement(VideoThemeProvider, {
        source: createSharedHeaderSource(fontId),
        element: "none",
        children: createElement(Pill, {
          x: 100,
          y: 45,
          width: 150,
          text: "Ag",
          color: "red",
        }),
      }),
    );
    // 13px capitals use 700/1000, 1490/2048, 730/1000 font units.
    assert.match(markup, new RegExp(`y="${baseline}"`));
    const slot = createSharedPillSlot(createSharedHeaderTheme(fontId), "Ag");
    assert.equal(slot.y, baseline);
    const result = getStockTextLayoutFromSlot(slot);
    assert.ok(result.ok && result.value.profile === "generic");
    assert.ok(
      Math.abs(result.value.layout.lines[0].run.advance - advance) < 1e-10,
    );
    assert.equal(
      createSharedPillSlot(createSharedHeaderTheme(fontId), "g", "ink").y,
      inkBaseline,
    );
  });
});

test("ink centering uses transformed NFC glyphs and the actual fallback400 symbol bounds", () => {
  const theme = createSharedHeaderTheme();
  theme.semantic.text.graphic.pill = {
    ...theme.semantic.text.graphic.pill,
    fontWeight: 700,
    textTransform: "uppercase",
  };
  const slot = createSharedPillSlot(theme, "e\u0301ß✓", "ink");
  const result = getStockTextLayoutFromSlot(slot);
  assert.ok(result.ok && result.value.profile === "generic");
  const run = result.value.layout.lines[0].run;
  assert.equal(run.text, "ÉSS✓");
  assert.deepEqual(
    run.graphemes.slice(0, 3).map(({ start, end }) => {
      return [start, end];
    }),
    [
      [0, 2],
      [2, 3],
      [2, 3],
    ],
  );
  assert.equal(run.graphemes[0].source.weight, 700);
  assert.equal(run.graphemes.at(-1)?.source.weight, 400);
  assert.ok(run.inkBounds);
  assert.ok(
    Math.abs(slot.y + (run.inkBounds.yMin + run.inkBounds.yMax) / 2 - 60) <
      1e-10,
  );
});

test("empty and space-only pills retain valid cap-centered geometry without ink", () => {
  ["", "   "].forEach((text) => {
    const slot = createSharedPillSlot(createSharedHeaderTheme(), text, "ink");
    const result = getStockTextLayoutFromSlot(slot);
    assert.equal(slot.y, 64.55);
    assert.ok(result.ok && result.value.profile === "generic");
    assert.equal(result.value.layout.inkBounds, undefined);
    assert.equal(result.value.layout.lines.length, text ? 1 : 0);
  });
});

test("pill overflow retains the caller identity, actual rectangle and authored size", () => {
  const slot = getPillTextSlot({
    theme: createSharedHeaderTheme(),
    x: 100,
    y: 45,
    width: 10,
    text: "Ag",
    color: "#ff5500",
    identity: {
      item: "fixture",
      slotId: "tag.count",
      fieldPath: ["count"],
      tokenPath: "text.graphic.pill",
    },
  });
  assert.deepEqual(slot.availableBounds, {
    x: 100.5,
    y: 45.5,
    width: 9,
    height: 29,
  });
  assert.equal(slot.fontSize, 13);
  const result = getStockTextLayoutFromSlot(slot);
  assert.ok(!result.ok);
  assert.equal(result.issues[0].reason, "word-overflow");
  assert.equal(result.issues[0].item, "fixture");
  assert.equal(result.issues[0].slotId, "tag.count");
  assert.deepEqual(result.issues[0].fieldPath, ["count"]);
  assert.equal(result.issues[0].availableWidth, 9);
});

test("malformed pill dimensions and available rectangles fail with structured input issues", () => {
  [0, -1, NaN, Infinity].forEach((value) => {
    const widthSlot = getPillTextSlot({
      theme: createSharedHeaderTheme(),
      x: 100,
      y: 45,
      width: value,
      text: "Ag",
      color: "#ff5500",
    });
    const theme = createSharedHeaderTheme();
    theme.components.Pill.height = value;
    [widthSlot, createSharedPillSlot(theme, "Ag")].forEach((slot) => {
      const result = getStockTextLayoutFromSlot(slot);
      assert.ok(!result.ok);
      assert.equal(result.issues[0].reason, "invalid-input");
      assert.equal(result.issues[0].slotId, "pill");
    });
  });
  [
    null,
    {},
    { x: NaN, y: 0, width: 1, height: 1 },
    { x: 0, y: 0, width: 0, height: 1 },
  ].forEach((availableBounds) => {
    // Deliberately passes malformed availableBounds payloads to runtime guard.
    /* oxlint-disable-next-line avandar/no-double-assertion --
       The malformed bounds are the case under test and the type forbids them */
    const malformedSlot = {
      ...createSharedPillSlot(createSharedHeaderTheme(), "Ag"),
      availableBounds,
    } as unknown as SingleLineTextSlot;
    const result = getStockTextLayoutFromSlot(malformedSlot);
    assert.ok(!result.ok);
    assert.equal(result.issues[0].field, "availableBounds");
  });
});

test("eyebrow and caption reports use the same authored positions as their generic SVG spans", () => {
  const theme = createSharedHeaderTheme();
  const eyebrow = getEyebrowTextSlot({ theme, text: "Ag", x: 70, y: 90 });
  const caption = getCaptionTextSlot({
    theme,
    text: "Ag",
    x: 400,
    anchor: "end",
  });
  (
    [
      [Eyebrow, eyebrow, { x: 70, y: 90 }],
      [Caption, caption, { x: 400, anchor: "end" as const }],
    ] as const
  ).forEach(([Component, slot, props]) => {
    const result = getStockTextLayoutFromSlot(slot);
    assert.ok(result.ok && result.value.profile === "generic");
    const run = result.value.layout.lines[0].run;
    const markup = renderToStaticMarkup(
      createElement(VideoThemeProvider, {
        source: createSharedHeaderSource(),
        element: "none",
        children: createElement(Component, {
          ...props,
          slotContext: slot,
          children: "Ag",
        }),
      }),
    );
    assert.ok(markup.includes(`data-text-slot="${slot.slotId}"`));
    assert.ok(
      markup.includes(
        `x="${slot.x - (slot.anchor === "end" ? run.advance : 0)}" y="${slot.y}"`,
      ),
    );
  });
});

test("anchored caption and eyebrow ink cannot escape their caller's canvas bounds", () => {
  const theme = createSharedHeaderTheme();
  const slots = [
    getCaptionTextSlot({ theme, text: "Ag", x: 1, anchor: "end" }),
    getEyebrowTextSlot({ theme, text: "Ag", x: 50, y: 1 }),
  ];
  const reasons = ["word-overflow", "height-overflow"];
  slots.forEach((slot, index) => {
    const result = getStockTextLayoutFromSlot(slot);
    assert.ok(!result.ok);
    assert.equal(result.issues[0].reason, reasons[index]);
    assert.equal(result.issues[0].slotId, slot.slotId);
    assert.equal(result.issues[0].field, "availableBounds");
  });
});

test("classic pills retain textBaseline for both alignments and ignore new anchored bounds", () => {
  const theme = makeResolvedVideoThemeFromSource(DEFAULT_VIDEO_THEME_SOURCE);
  (["cap", "ink"] as const).forEach((alignment) => {
    const slot = createSharedPillSlot(theme, "g", alignment);
    assert.equal(slot.y, 65);
    const result = getStockTextLayoutFromSlot({
      ...slot,
      availableBounds: { x: 999, y: 999, width: 1, height: 1 },
    });
    assert.equal(result.ok, true);
  });
});

function _drawMeasuredPill(color: string): string {
  // Only the paint-measured context applies the pill's rounded enclosure.
  return renderToStaticMarkup(
    createElement(VideoThemeProvider, {
      source: createSharedHeaderSource(),
      element: "none",
      children: createElement(PaintMeasuredTextFitContext.Provider, {
        value: true,
        children: createElement(Pill, {
          x: 100,
          y: 45,
          width: 52,
          text: "WWWW",
          color,
          fit: { slotId: "tag.label", fieldPath: ["label"] },
        }),
      }),
    }),
  );
}

test("a pill outline with colour alpha 0 leaves the whole rectangle to its text", () => {
  const slot = getPillTextSlot({
    theme: createSharedHeaderTheme(),
    x: 100,
    y: 45,
    width: 150,
    text: "Ag",
    color: "#ff550000",
  });
  assert.deepEqual(slot.availableBounds, {
    x: 100,
    y: 45,
    width: 150,
    height: 30,
  });
  assert.equal(slot.width, 150);
});

(["#ff5500", "#ff550080"] as const).forEach((color) => {
  test(`a pill outline in ${color} insets its text rectangle by half a pixel on every side`, () => {
    const slot = getPillTextSlot({
      theme: createSharedHeaderTheme(),
      x: 100,
      y: 45,
      width: 150,
      text: "Ag",
      color,
    });
    assert.deepEqual(slot.availableBounds, {
      x: 100.5,
      y: 45.5,
      width: 149,
      height: 29,
    });
    assert.equal(slot.width, 149);
  });
});

// At width 52, WWWW fits the pill only when the outline takes no room.
test("a paint-measured pill with outline colour alpha 0 draws text that needs the outline's room", () => {
  assert.doesNotThrow(() => {
    return _drawMeasuredPill("#ff550000");
  });
});

test("a paint-measured pill with an opaque outline refuses that text as word-overflow", () => {
  assert.throws(() => {
    return _drawMeasuredPill("#ff5500");
  }, /stock-graphic\/tag\.label: word-overflow \(field label\)/u);
});
