import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import {
  makeVideoThemeSourceFromStockThemeExtreme,
  STOCK_THEME_EXTREMES,
} from "../../../../../tests/helpers/stockThemeExtremes/stockThemeExtremes";
import { VideoThemeProvider } from "../../../../videoTheme/VideoThemeProvider/VideoThemeProvider";
import {
  sourceMergeChangedInput,
  sourceMergeDefaultInput,
} from "../../../presets/SourceMerge/SourceMerge.fixtures";
import { StockGraphic } from "../../../StockGraphic/StockGraphic";
import type { StockThemeExtreme } from "../../../../../tests/helpers/stockThemeExtremes/stockThemeExtremes";
import type { VideoThemePatch } from "../../../../videoTheme/videoTheme.types";
import type { SourceMergeInput } from "../../../presets/SourceMerge/SourceMerge.schema";

function _render({
  frame,
  input = sourceMergeDefaultInput,
  extreme,
  patches,
}: Readonly<{
  frame: number;
  input?: SourceMergeInput;
  extreme?: StockThemeExtreme;
  patches?: VideoThemePatch[];
}>): string {
  const graphic = createElement(StockGraphic, {
    preset: "source-merge",
    frame,
    input,
  });
  const source = extreme
    ? makeVideoThemeSourceFromStockThemeExtreme({
        extreme,
        presetId: "source-merge",
      })
    : patches
      ? makeVideoThemeSourceFromStockThemeExtreme({
          extreme: { name: "patched", themeId: "classic", patches },
          presetId: "source-merge",
        })
      : undefined;
  return source
    ? renderToStaticMarkup(
        createElement(VideoThemeProvider, {
          source,
          element: "none",
          children: graphic,
        }),
      )
    : renderToStaticMarkup(graphic);
}

function _count({
  markup,
  pattern,
}: Readonly<{ markup: string; pattern: RegExp }>): number {
  return (markup.match(pattern) ?? []).length;
}

function _destinationOpacity(markup: string): number {
  const match = markup.match(
    /data-merge-destination="true"[^>]*opacity="([^"]+)"/u,
  );
  assert.ok(match, "destination hook");
  return Number(match[1]);
}

function _dotPosition({
  markup,
  hook,
}: Readonly<{ markup: string; hook: string }>): [number, number] {
  const match = markup.match(
    new RegExp(`${hook}[\\s\\S]*?<circle cx="([^"]+)" cy="([^"]+)"`, "u"),
  );
  assert.ok(match, `${hook} dot`);
  return [Number(match[1]), Number(match[2])];
}

function _pathPoints(d: string): Array<[number, number]> {
  const numbers = [...d.matchAll(/-?\d+(?:\.\d+)?/gu)].map((match) => {
    return Number(match[0]);
  });
  return numbers.flatMap((value, index) => {
    return index % 2 === 0
      ? [[value, numbers[index + 1]] as [number, number]]
      : [];
  });
}

function _frontTip({
  markup,
  hook,
}: Readonly<{ markup: string; hook: string }>): [number, number] {
  const match = markup.match(
    new RegExp(`${hook}[\\s\\S]*?<path[^>]*\\bd="([^"]+)"`, "u"),
  );
  assert.ok(match, `${hook} front path`);
  const points = _pathPoints(match[1]);
  const tip = points.at(-1);
  assert.ok(tip);
  return tip;
}

test("each source contacts in its slot, then one output reaches the destination", () => {
  const early = _render({ frame: 41 });
  assert.equal(_destinationOpacity(early), 0, "no destination paint at f41");
  assert.equal(
    _count({ markup: early, pattern: /data-merge-output/g }),
    0,
    "no output at f41",
  );
  [
    { before: 61, at: 62 },
    { before: 68, at: 69 },
    { before: 75, at: 76 },
  ].forEach(({ before, at }, index) => {
    assert.equal(
      _count({
        markup: _render({ frame: before }),
        pattern: /data-merge-arrived=/g,
      }),
      index,
      `arrived count before f${at}`,
    );
    assert.equal(
      _count({
        markup: _render({ frame: at }),
        pattern: /data-merge-arrived=/g,
      }),
      index + 1,
      `arrived count at f${at}`,
    );
  });
  assert.equal(
    _count({
      markup: _render({ frame: 89 }),
      pattern: /data-merge-output/g,
    }),
    0,
    "no output before launch",
  );
  assert.ok(
    _count({
      markup: _render({ frame: 90 }),
      pattern: /data-merge-output/g,
    }) > 0,
    "output launches at f90",
  );
  assert.equal(_destinationOpacity(_render({ frame: 107 })), 0);
  assert.ok(_destinationOpacity(_render({ frame: 108 })) > 0);
  assert.equal(_destinationOpacity(_render({ frame: 114 })), 1);
  assert.equal(_destinationOpacity(_render({ frame: 150 })), 1);
});

test("the traveling dot sits on the revealed front tip on moving frames", () => {
  const contacts = [62, 69, 76];
  [40, 48, 55, 61, 62, 68, 69, 75].forEach((frame) => {
    const markup = _render({ frame });
    [0, 1, 2]
      .filter((index) => {
        return frame <= contacts[index];
      })
      .forEach((index) => {
        const dot = _dotPosition({
          markup,
          hook: `data-merge-dot="${index}"`,
        });
        const tip = _frontTip({
          markup,
          hook: `data-merge-front="${index}"`,
        });
        const distance = Math.hypot(dot[0] - tip[0], dot[1] - tip[1]);
        assert.ok(
          distance <= 1,
          `f${frame} source ${index}: dot ${dot} vs tip ${tip}`,
        );
      });
  });
  [95, 100, 107].forEach((frame) => {
    const markup = _render({ frame });
    const dot = _dotPosition({
      markup,
      hook: `data-merge-output-dot="true"`,
    });
    const tip = _frontTip({
      markup,
      hook: `data-merge-output-front="true"`,
    });
    assert.ok(
      Math.hypot(dot[0] - tip[0], dot[1] - tip[1]) <= 1,
      `output f${frame}`,
    );
    assert.equal(dot[1], 323, "output stays on its centerline");
  });
});

test("packet-off fronts make the same contacts with no dot painted", () => {
  [45, 61, 62, 95].forEach((frame) => {
    const markup = _render({ frame, input: sourceMergeChangedInput });
    assert.equal(
      _count({ markup, pattern: /data-merge-dot=/g }),
      0,
      `no dot at f${frame}`,
    );
    assert.ok(
      _count({ markup, pattern: /data-merge-front=/g }) >= 1,
      `front at f${frame}`,
    );
  });
  assert.equal(
    _count({
      markup: _render({ frame: 62, input: sourceMergeChangedInput }),
      pattern: /data-merge-arrived=/g,
    }),
    1,
  );
  assert.equal(
    _destinationOpacity(
      _render({ frame: 150, input: sourceMergeChangedInput }),
    ),
    1,
  );
});

test("counts center on the hub and equal names stay separate sources", () => {
  const one = {
    ...sourceMergeDefaultInput,
    sources: [sourceMergeDefaultInput.sources[0]],
  };
  const arrivedOne = _render({ frame: 62, input: one }).match(
    /data-merge-arrived="0"[^>]*cy="([^"]+)"/u,
  );
  assert.ok(arrivedOne);
  assert.ok(
    Math.abs(Number(arrivedOne[1]) - 323) <= 1,
    "one source meets the hub on its centerline",
  );
  const equalNames = {
    ...sourceMergeDefaultInput,
    sources: [
      { name: "Same", kind: "CSV", color: "$color.accentAlt" },
      { name: "Same", kind: "CSV", color: "$color.accentAlt" },
    ],
  };
  const two = _render({ frame: 150, input: equalNames });
  assert.equal(_count({ markup: two, pattern: /data-merge-source=/g }), 2);
  assert.equal(_count({ markup: two, pattern: /data-merge-arrived=/g }), 2);
  const ports = [...two.matchAll(/data-merge-arrived="\d+"[^>]*cy="([^"]+)"/gu)]
    .map((match) => {
      return Number(match[1]);
    })
    .sort((a, b) => {
      return a - b;
    });
  assert.equal(ports.length, 2);
  assert.ok(
    Math.abs(ports[0] + ports[1] - 646) <= 2,
    `two ports symmetric about the hub: ${ports}`,
  );
});

test("the hub confirms once in the same window for every count", () => {
  const confirm = ({
    frame,
    input,
  }: Readonly<{ frame: number; input?: SourceMergeInput }>): number => {
    const match = _render({ frame, input }).match(
      /data-merge-confirm="true"[^>]*opacity="([^"]+)"/u,
    );
    assert.ok(match, "confirm hook");
    return Number(match[1]);
  };
  assert.equal(confirm({ frame: 77 }), 0);
  assert.ok(confirm({ frame: 83 }) > 0);
  assert.ok(confirm({ frame: 89 }) > 0);
  assert.equal(confirm({ frame: 90 }), 0);
  const one = {
    ...sourceMergeDefaultInput,
    sources: [sourceMergeDefaultInput.sources[0]],
  };
  assert.ok(confirm({ frame: 83, input: one }) > 0);
  assert.equal(confirm({ frame: 77, input: one }), 0);
});

test("the output ends at the destination's painted edge under theme margins", () => {
  [40, 96].forEach((margin) => {
    const markup = _render({
      frame: 150,
      patches: [
        {
          other: {
            video: { semantic: { layout: { graphic: { margin } } } },
          },
        },
      ],
    });
    const tip = _frontTip({
      markup,
      hook: `data-merge-output-front="true"`,
    });
    assert.ok(
      Math.abs(tip[0] - (960 - margin - 234)) <= 1,
      `margin ${margin}: output ends at ${tip[0]}`,
    );
  });
});

test("contacts and the destination hold under every theme extreme", () => {
  const anticipating: StockThemeExtreme = {
    name: "anticipating-curves",
    themeId: "classic",
    patches: [
      {
        other: {
          video: {
            semantic: {
              motion: {
                travel: { easing: [0.25, -1, 0.75, 2] },
                entrance: { easing: [0.25, -1, 0.75, 2] },
                depart: { easing: [0.25, -1, 0.75, 2] },
                reveal: { easing: [0.25, -1, 0.75, 2], duration: 60 },
              },
            },
          },
        },
      },
    ],
  };
  const heaviest: StockThemeExtreme = {
    name: "heaviest-lines",
    themeId: "classic",
    patches: [
      {
        other: {
          video: { semantic: { stroke: { default: 12, scale: 3 } } },
        },
      },
    ],
  };
  [...STOCK_THEME_EXTREMES, anticipating, heaviest].forEach((extreme) => {
    assert.equal(
      _count({
        markup: _render({ frame: 61, extreme }),
        pattern: /data-merge-arrived=/g,
      }),
      0,
      `${extreme.name}: none arrived at f61`,
    );
    assert.equal(
      _count({
        markup: _render({ frame: 76, extreme }),
        pattern: /data-merge-arrived=/g,
      }),
      3,
      `${extreme.name}: all arrived at f76`,
    );
    assert.equal(
      _destinationOpacity(_render({ frame: 150, extreme })),
      1,
      `${extreme.name}: complete by f150`,
    );
  });
});
