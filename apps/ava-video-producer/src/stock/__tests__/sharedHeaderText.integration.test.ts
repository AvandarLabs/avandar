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
import { Caption } from "../graphics-common/Caption";
import { Eyebrow } from "../graphics-common/Eyebrow";
import {
  getCaptionTextSlot,
  getEyebrowTextSlot,
  getPillTextSlot,
} from "../graphics-common/getSharedGraphicTextSlots";
import { Pill } from "../graphics-common/Pill";
import { Text } from "../graphics-common/Text";
import type { ResolvedVideoTheme } from "../../videoTheme/videoTheme.types";
import type { SingleLineTextSlot } from "../contracts/stockTextLayout/stockTextLayout.types";

type FontId = "figtreeStudio" | "inter" | "jetbrainsMono";
function _source(fontId: FontId = "figtreeStudio") {
  return getScopedVideoThemeSource({
    outer: DEFAULT_VIDEO_THEME_SOURCE,
    inner: {
      patches: [
        {
          other: {
            video: {
              atomic: { fontFamily: { pillTest: fontId } },
              semantic: {
                text: {
                  graphic: {
                    pill: {
                      family: "$atomic.fontFamily.pillTest",
                      lineHeight: 1.5,
                    },
                    eyebrow: {
                      family: "$atomic.fontFamily.pillTest",
                      lineHeight: 1.5,
                    },
                    caption: {
                      family: "$atomic.fontFamily.pillTest",
                      lineHeight: 1.5,
                    },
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
function _theme(fontId?: FontId) {
  const theme = makeResolvedVideoThemeFromSource(_source(fontId));
  return {
    ...theme,
    semantic: {
      ...theme.semantic,
      text: {
        ...theme.semantic.text,
        graphic: { ...theme.semantic.text.graphic },
      },
    },
    components: { ...theme.components, Pill: { ...theme.components.Pill } },
  };
}
function _slot(
  theme: ResolvedVideoTheme,
  text: string,
  alignment?: "cap" | "ink",
) {
  return getPillTextSlot({ theme, x: 100, y: 45, width: 150, text, alignment });
}

for (const [fontId, baseline, advance, inkBaseline] of [
  ["figtreeStudio", 64.55, 16.432, 61.95],
  ["inter", 64.72900390625, 16.94189453125, 62.18994140625],
  ["jetbrainsMono", 64.745, 15.6, 62.47],
] as const) {
  test(`${fontId} Pill centers measured capitals instead of using the classic offset`, () => {
    const markup = renderToStaticMarkup(
      createElement(VideoThemeProvider, {
        source: _source(fontId),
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
    const slot = _slot(_theme(fontId), "Ag");
    assert.equal(slot.y, baseline);
    const result = getStockTextLayoutFromSlot(slot);
    assert.ok(result.ok && result.value.profile === "generic");
    assert.ok(
      Math.abs(result.value.layout.lines[0].run.advance - advance) < 1e-10,
    );
    assert.equal(_slot(_theme(fontId), "g", "ink").y, inkBaseline);
  });
}

test("ink centering uses transformed NFC glyphs and the actual fallback400 symbol bounds", () => {
  const theme = _theme();
  theme.semantic.text.graphic.pill = {
    ...theme.semantic.text.graphic.pill,
    fontWeight: 700,
    textTransform: "uppercase",
  };
  const slot = _slot(theme, "e\u0301ß✓", "ink");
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
  for (const text of ["", "   "]) {
    const slot = _slot(_theme(), text, "ink");
    const result = getStockTextLayoutFromSlot(slot);
    assert.equal(slot.y, 64.55);
    assert.ok(result.ok && result.value.profile === "generic");
    assert.equal(result.value.layout.inkBounds, undefined);
    assert.equal(result.value.layout.lines.length, text ? 1 : 0);
  }
});

test("pill overflow retains the caller identity, actual rectangle and authored size", () => {
  const slot = getPillTextSlot({
    theme: _theme(),
    x: 100,
    y: 45,
    width: 10,
    text: "Ag",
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
  for (const value of [0, -1, NaN, Infinity]) {
    const widthSlot = getPillTextSlot({
      theme: _theme(),
      x: 100,
      y: 45,
      width: value,
      text: "Ag",
    });
    const theme = _theme();
    theme.components.Pill.height = value;
    for (const slot of [widthSlot, _slot(theme, "Ag")]) {
      const result = getStockTextLayoutFromSlot(slot);
      assert.ok(!result.ok);
      assert.equal(result.issues[0].reason, "invalid-input");
      assert.equal(result.issues[0].slotId, "pill");
    }
  }
  for (const availableBounds of [
    null,
    {},
    { x: NaN, y: 0, width: 1, height: 1 },
    { x: 0, y: 0, width: 0, height: 1 },
  ]) {
    const result = getStockTextLayoutFromSlot({
      ..._slot(_theme(), "Ag"),
      availableBounds,
    } as unknown as SingleLineTextSlot);
    assert.ok(!result.ok);
    assert.equal(result.issues[0].field, "availableBounds");
  }
});

test("eyebrow and caption reports use the same authored positions as their generic SVG spans", () => {
  const theme = _theme();
  const eyebrow = getEyebrowTextSlot({ theme, text: "Ag", x: 70, y: 90 });
  const caption = getCaptionTextSlot({
    theme,
    text: "Ag",
    x: 400,
    anchor: "end",
  });
  for (const [Component, slot, props] of [
    [Eyebrow, eyebrow, { x: 70, y: 90 }],
    [Caption, caption, { x: 400, anchor: "end" as const }],
  ] as const) {
    const result = getStockTextLayoutFromSlot(slot);
    assert.ok(result.ok && result.value.profile === "generic");
    const run = result.value.layout.lines[0].run;
    const markup = renderToStaticMarkup(
      createElement(VideoThemeProvider, {
        source: _source(),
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
  }
});

test("anchored caption and eyebrow ink cannot escape their caller's canvas bounds", () => {
  const theme = _theme();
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
  for (const alignment of ["cap", "ink"] as const) {
    const slot = _slot(theme, "g", alignment);
    assert.equal(slot.y, 65);
    const result = getStockTextLayoutFromSlot({
      ...slot,
      availableBounds: { x: 999, y: 999, width: 1, height: 1 },
    });
    assert.equal(result.ok, true);
  }
});

test("raw text refuses stale single-line context instead of painting a different measured run", () => {
  const source = _source();
  const slot = _slot(_theme(), "Ag");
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

function _renderPill(
  source: ReturnType<typeof _source>,
  props: Readonly<{
    x: number;
    y: number;
    width: number;
    text: string;
    slotContext?: SingleLineTextSlot;
  }>,
) {
  return renderToStaticMarkup(
    createElement(VideoThemeProvider, {
      source,
      element: "none",
      children: createElement(Pill, { ...props, color: "red" }),
    }),
  );
}

test("Pill rechecks same-center narrower rectangles with the supplied stable identity", () => {
  const context = {
    ..._slot(_theme(), "Longish"),
    item: "fixture",
    slotId: "tag.count",
    fieldPath: ["count"],
  };
  assert.throws(() => {
    return _renderPill(_source(), {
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
    outer: _source(),
    inner: {
      patches: [{ components: { Pill: { defaultProps: { height: 12 } } } }],
    },
  });
  const context = {
    ..._slot(_theme(), "Ag"),
    item: "fixture",
    slotId: "tag.count",
    fieldPath: ["count"],
  };
  assert.throws(() => {
    return _renderPill(source, {
      x: 100,
      y: 54,
      width: 150,
      text: "Ag",
      slotContext: context,
    });
  }, /fixture\/tag.count: height-overflow/);
});

test("generic Pill explicitly rejects unverified rough inner geometry with stable context", () => {
  const theme = _theme();
  theme.semantic = {
    ...theme.semantic,
    sketch: {
      ...theme.semantic.sketch,
      box: { roughness: 2, randomness: 2, bowing: 1, seed: 1 },
    },
  };
  const slot = {
    ..._slot(theme, "Ag"),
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
  const source = getScopedVideoThemeSource({
    outer: _source(),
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
  const theme = makeResolvedVideoThemeFromSource(source);
  const slot: SingleLineTextSlot = {
    ..._slot(theme, "#"),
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
  const source = getScopedVideoThemeSource({
    outer: _source(),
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
  const context = {
    ..._slot(_theme(), "Ag"),
    item: "fixture",
    slotId: "tag.count",
    fieldPath: ["count"],
  };
  assert.throws(() => {
    return _renderPill(source, {
      x: 100,
      y: 45,
      width: 150,
      text: "Ag",
      slotContext: context,
    });
  }, /fixture\/tag.count: unsupported-geometry/);
});

test("classic rough Pill preserves its exact pre-fix serialized markup", () => {
  const source = getScopedVideoThemeSource({
    outer: DEFAULT_VIDEO_THEME_SOURCE,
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
  const markup = _renderPill(source, { x: 100, y: 45, width: 150, text: "Ag" });
  assert.equal(markup.length, 1688);
  assert.equal(
    createHash("sha256").update(markup).digest("hex"),
    "5c1b5cd78d069daca2c02c7a29b9ab1e82431e5bef7ca34181d8014a52c8d918",
  );
});
