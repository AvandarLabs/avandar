import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { BUILT_IN_VIDEO_THEMES } from "../../../../videoTheme/makeVideoThemeLibraryFromDocuments/makeVideoThemeLibraryFromDocuments";
import { VideoThemeProvider } from "../../../../videoTheme/VideoThemeProvider/VideoThemeProvider";
import { VideoThemeSnapshots } from "../../../../videoTheme/VideoThemeSnapshots/VideoThemeSnapshots";
import { StockGraphic } from "../../../StockGraphic/StockGraphic";
import { PairedContrast } from "../PairedContrast";
import { DEFAULT_INPUT } from "../PairedContrast.fixtures";
import type { Input } from "../PairedContrast.schema";
import type { StockRequest } from "../../../contracts/StockContract.types";

/** Three rows at the longest schema-accepted Latin lengths. */
const LONG_LATIN_INPUT: Input = {
  ...DEFAULT_INPUT,
  alternatives: DEFAULT_INPUT.alternatives.map((item) => {
    return { ...item, label: "W".repeat(24) };
  }),
  criteria: Array.from({ length: 3 }, (_, index) => {
    return {
      id: `criterion-${index}`,
      label: "W".repeat(20),
      leftText: "W".repeat(34),
      rightText: "W".repeat(34),
    };
  }),
  focusCriterionId: "criterion-1",
  comparisonLabel: "W".repeat(48),
};

function _render({
  frame,
  input = DEFAULT_INPUT,
}: Readonly<{ frame: number; input?: Input }>): string {
  return renderToStaticMarkup(
    createElement(
      "svg",
      { viewBox: "0 0 960 600" },
      createElement(PairedContrast, {
        frame,
        input,
        accent: "#aabbcc",
        id: "test",
      }),
    ),
  );
}

function _drawStock({
  request,
  frame,
}: Readonly<{ request: StockRequest; frame: number }>): string {
  const theme = VideoThemeSnapshots.fromLibrary({
    library: BUILT_IN_VIDEO_THEMES,
    themeId: "figtree-studio",
    patches: [
      {
        other: {
          video: {
            semantic: {
              motion: { tempo: 0.8, easingProfile: "authored" },
            },
          },
        },
      },
    ],
  });
  return renderToStaticMarkup(
    createElement(VideoThemeProvider, {
      source: VideoThemeSnapshots.toSource({
        snapshot: theme,
        overrideIds: [],
      }),
      element: "none",
      children: createElement(StockGraphic, { ...request, frame }),
    }),
  );
}

function _getAttribute({
  tag,
  name,
}: Readonly<{ tag: string; name: string }>): string {
  const match = tag.match(new RegExp(`${name}="([^"]*)"`));
  assert.ok(match, `${name} in ${tag}`);
  return match[1];
}

function _getBand(markup: string) {
  const match = markup.match(/<rect[^>]*data-comparison-band[^>]*>/);
  assert.ok(match, "band rect");
  const tag = match[0];
  const value = (name: string) => {return _getAttribute({ tag, name })};
  return {
    id: value("data-comparison-band"),
    x: Number(value("x")),
    y: Number(value("y")),
    width: Number(value("width")),
    height: Number(value("height")),
    fill: value("fill"),
    fillOpacity: Number(value("fill-opacity")),
    stroke: value("stroke"),
    strokeWidth: tag.includes("stroke-width=")
      ? Number(value("stroke-width"))
      : 1,
    strokeOpacity: Number(value("stroke-opacity")),
  };
}

function _getCriterionGroup({
  markup,
  id,
}: Readonly<{ markup: string; id: string }>): string {
  const start = markup.indexOf(`data-criterion="${id}"`);
  assert.ok(start >= 0, id);
  const rest = markup.slice(start);
  const followingStart = rest.indexOf("data-criterion=", 1);
  return followingStart > 0 ? rest.slice(0, followingStart) : rest;
}

function _getCriterionInk({
  markup,
  id,
}: Readonly<{ markup: string; id: string }>) {
  const group = _getCriterionGroup({ markup, id });
  const texts = [
    ...group.matchAll(
      /<text[^>]*\sy="([^"]+)"[^>]*font-size="([^"]+)"[^>]*>([\s\S]*?)<\/text>/g,
    ),
  ];
  assert.equal(texts.length, 3, id);
  const bounds = texts.map(([, y, size, inner]) => {
    const fontSize = Number(size);
    const lines = (inner.match(/<tspan/g) ?? []).length;
    const first = Number(y);
    const last = first + (lines - 1) * fontSize * 1.3;
    return { top: first - fontSize * 0.905, bottom: last + fontSize * 0.212 };
  });
  return {
    top: Math.min(...bounds.map(({ top }) => {return top})),
    bottom: Math.max(...bounds.map(({ bottom }) => {return bottom})),
  };
}

test("the neutral band settles by f115 with no separate lower rule", () => {
  const opening = _getBand(_render({ frame: 83 }));
  assert.equal(opening.strokeOpacity, 0);
  assert.equal(opening.fillOpacity, 0);
  const settled = [115, 150, 167].map((frame) => {
    return _getBand(_render({ frame }));
  });
  settled.forEach((band) => {
    assert.deepEqual(band, settled[0]);
    assert.equal(band.strokeOpacity, 1);
    assert.equal(band.width, 848);
  });
  const markup = _render({ frame: 150 });
  const panel = markup.match(/<rect x="48" y="146"[^>]*>/);
  assert.ok(panel, "panel rect");
  assert.equal(
    settled[0].stroke,
    _getAttribute({ tag: panel[0], name: "stroke" }),
  );
  assert.notEqual(settled[0].stroke, "#aabbcc");
  assert.notEqual(settled[0].fill, "#aabbcc");
  assert.equal(settled[0].strokeWidth, 2);
  assert.doesNotMatch(markup, /<line/);
});

test("band edges keep 12 units from own ink and clear neighbours", () => {
  const inputs = [
    DEFAULT_INPUT,
    ...Array.from({ length: 3 }, (_, index) => {
      return { ...LONG_LATIN_INPUT, focusCriterionId: `criterion-${index}` };
    }),
  ];
  inputs.forEach((input) => {
    const markup = _render({ frame: 150, input });
    const band = _getBand(markup);
    assert.equal(band.id, input.focusCriterionId);
    const ownInk = _getCriterionInk({ markup, id: input.focusCriterionId });
    const innerTop = band.y + band.strokeWidth / 2;
    const innerBottom = band.y + band.height - band.strokeWidth / 2;
    assert.ok(ownInk.top - innerTop >= 12, `top ${ownInk.top - innerTop}`);
    assert.ok(innerBottom - ownInk.bottom >= 12, "bottom clearance");
    input.criteria.forEach(({ id }) => {
      if (id === input.focusCriterionId) {
        return;
      }
      const ink = _getCriterionInk({ markup, id });
      assert.ok(
        band.y + band.height < ink.top || band.y > ink.bottom,
        `band touches ${id}`,
      );
    });
    const footer = markup.match(
      /<text[^>]*\sy="([^"]+)"[^>]*font-size="16"[^>]*>([\s\S]*?)<\/text>/,
    );
    assert.ok(footer, "footer text");
    const footerTop = Number(footer[1]) - 16 * 0.905;
    assert.ok(band.y + band.height < footerTop, "band clears footer");
    assert.ok(footerTop > 554, "footer clears panel bottom");
  });
});

test("every pair is fully visible by f83 at the slowest tempo", () => {
  const input = {
    ...DEFAULT_INPUT,
    criteria: [
      ...DEFAULT_INPUT.criteria,
      { id: "extra", label: "Extra", leftText: "Left", rightText: "Right" },
    ],
  };
  const markup = _drawStock({
    request: { preset: "paired-contrast", input },
    frame: 83,
  });
  const groups = [
    ...markup.matchAll(/<g[^>]*data-criterion="([^"]+)"[^>]*>/g),
  ];
  assert.equal(groups.length, 3);
  groups.forEach(([tag, id]) => {
    assert.equal(_getAttribute({ tag, name: "opacity" }), "1", id);
  });
});

test("paired values share fill and size in the settled hold", () => {
  const markup = _render({ frame: 150, input: LONG_LATIN_INPUT });
  LONG_LATIN_INPUT.criteria.forEach(({ id }) => {
    const group = _getCriterionGroup({ markup, id });
    const values = [...group.matchAll(/<text[^>]*font-size="18"[^>]*>/g)].map(
      ([tag]) => {return tag},
    );
    assert.equal(values.length, 2, id);
    assert.equal(
      _getAttribute({ tag: values[0], name: "fill" }),
      _getAttribute({ tag: values[1], name: "fill" }),
      id,
    );
  });
});

test("the footer holds its own slot at full opacity from f115", () => {
  [115, 150, 167].forEach((frame) => {
    const markup = _render({ frame });
    const match = markup.match(
      /<g opacity="([^"]+)" aria-label="Same task, different review">/,
    );
    assert.ok(match, "footer group");
    assert.equal(match[1], "1", `frame ${frame}`);
  });
  assert.match(_render({ frame: 150 }), /<text[^>]*\sy="578"/);
});

test("reader focus follows its ID after reorder with brackets off", () => {
  const input = {
    ...DEFAULT_INPUT,
    criteria: [...DEFAULT_INPUT.criteria].reverse(),
    focusCriterionId: "reader",
    showPairBrackets: false,
  };
  const markup = _render({ frame: 150, input });
  assert.doesNotMatch(markup, /data-pair-bracket=/);
  const band = _getBand(markup);
  assert.equal(band.id, "reader");
  const readerInk = _getCriterionInk({ markup, id: "reader" });
  const handoffInk = _getCriterionInk({ markup, id: "handoff" });
  assert.ok(band.y < readerInk.top);
  assert.ok(band.y + band.height > readerInk.bottom);
  assert.ok(band.y > handoffInk.bottom, "band left the handoff row");
});

test("long latin rows render identically on backward seeks", () => {
  const frames = [0, 83, 115, 150, 179];
  const samples = frames.map((frame) => {
    return _render({ frame, input: LONG_LATIN_INPUT });
  });
  [...frames].reverse().forEach((frame) => {
    assert.equal(
      _render({ frame, input: LONG_LATIN_INPUT }),
      samples[frames.indexOf(frame)],
    );
  });
});
