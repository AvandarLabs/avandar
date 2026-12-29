import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import {
  makeStockTextExtremes,
  makeVideoThemeSourceFromStockThemeExtreme,
  STOCK_THEME_EXTREMES,
} from "../../../../../tests/helpers/stockThemeExtremes/stockThemeExtremes";
import { VideoThemeProvider } from "../../../../videoTheme/VideoThemeProvider/VideoThemeProvider";
import { StockGraphic } from "../../../StockGraphic/StockGraphic";
import { DEFAULT_INPUT, fixtures } from "../OfflineLedger.fixtures";
import type { StockThemeExtreme } from "../../../../../tests/helpers/stockThemeExtremes/stockThemeExtremes";
import type { Input } from "../OfflineLedger.schema";
import { propEq } from "@avandar/utils";

function _render({
  frame,
  input = DEFAULT_INPUT,
  extreme,
}: Readonly<{
  frame: number;
  input?: Input;
  extreme?: StockThemeExtreme;
}>): string {
  const graphic = createElement(StockGraphic, {
    preset: "offline-ledger",
    frame,
    input,
  });
  if (!extreme) {
    return renderToStaticMarkup(graphic);
  }
  return renderToStaticMarkup(
    createElement(VideoThemeProvider, {
      source: makeVideoThemeSourceFromStockThemeExtreme({
        extreme,
        presetId: "offline-ledger",
      }),
      element: "none",
      children: graphic,
    }),
  );
}

function _count({
  markup,
  pattern,
}: Readonly<{ markup: string; pattern: RegExp }>): number {
  return (markup.match(pattern) ?? []).length;
}

function _entryOpacity({
  markup,
  id,
}: Readonly<{ markup: string; id: string }>): number {
  const match = markup.match(
    new RegExp(`data-ledger-entry="${id}"[^>]*opacity="([^"]+)"`, "u"),
  );
  assert.ok(match, `entry ${id} opacity`);
  return Number(match[1]);
}

/** Every stamped mark path in paint order: row, impression, row, impression. */
function _markShapes(markup: string): string[] {
  return [
    ...markup.matchAll(/data-ledger-mark="\d+"[^>]*><path[^>]*\bd="([^"]+)"/gu),
  ].map((match) => {
    return match[1];
  });
}

test("offline holds the empty page, then each row confirms one frame before its impression", () => {
  const online = _render({ frame: 31 });
  assert.match(online, /data-connection="available"/);
  DEFAULT_INPUT.entries.forEach(({ id }) => {
    assert.equal(
      _entryOpacity({ markup: online, id }),
      0,
      `no row ink at f31: ${id}`,
    );
  });
  const emptyPage = _render({ frame: 43 });
  assert.match(emptyPage, /data-connection="unavailable"/);
  DEFAULT_INPUT.entries.forEach(({ id }) => {
    assert.equal(
      _entryOpacity({ markup: emptyPage, id }),
      0,
      `no row ink at f43: ${id}`,
    );
  });
  assert.equal(
    _count({ markup: emptyPage, pattern: /data-local-impression=/g }),
    0,
  );
  // Row start, row confirmation, impression settle: f, f+10, f+11.
  [
    { confirm: 54, settle: 55 },
    { confirm: 70, settle: 71 },
    { confirm: 86, settle: 87 },
  ].forEach(({ confirm, settle }, index) => {
    assert.equal(
      _count({
        markup: _render({ frame: confirm }),
        pattern: /data-local-impression=/g,
      }),
      index,
      `no impression yet at confirmation f${confirm}`,
    );
    const settled = _render({ frame: settle });
    assert.equal(
      _count({ markup: settled, pattern: /data-local-impression=/g }),
      index + 1,
      `exactly one new impression at f${settle}`,
    );
    assert.match(
      settled,
      new RegExp(
        `data-local-impression="${DEFAULT_INPUT.entries[index].id}"`,
        "u",
      ),
    );
  });
});

test("row and impression carry the same mark shape, distinct per entry position", () => {
  const dense = fixtures.find(propEq("id", "dense"))!.input;
  const settled = _render({ frame: 150, input: dense });
  const marks = _markShapes(settled);
  assert.equal(marks.length, 8, "one row mark and one impression mark each");
  const shapes = dense.entries.map((entry, index) => {
    assert.equal(
      marks[index * 2 + 1],
      marks[index * 2],
      `paired mark for ${entry.id}`,
    );
    return marks[index * 2];
  });
  assert.equal(new Set(shapes).size, 4, "four distinguishable marks");
});

test("impressions off confirms through the row mark alone; labels off paints no text", () => {
  const noDrawer = {
    ...DEFAULT_INPUT,
    showStorageImpressions: false,
  };
  const before = _render({ frame: 53, input: noDrawer });
  const confirmed = _render({ frame: 54, input: noDrawer });
  assert.equal(
    _count({ markup: confirmed, pattern: /data-local-impression=/g }),
    0,
  );
  const id = DEFAULT_INPUT.entries[0].id;
  assert.equal(_markShapes(confirmed).length, 3, "row marks only");
  // The row mark's paint changes at confirmation even without a drawer.
  const paint = (markup: string): string => {
    const match = markup.match(
      new RegExp(
        `data-ledger-entry="${id}"[\\s\\S]*?data-ledger-mark="0"([^>]*)`,
        "u",
      ),
    );
    assert.ok(match, "row mark hook");
    return match[1];
  };
  assert.notEqual(paint(confirmed), paint(before));
  const noLabels = _render({
    frame: 150,
    input: { ...DEFAULT_INPUT, showLabels: false },
  });
  assert.doesNotMatch(noLabels, /<text/);
  assert.equal(
    _count({ markup: noLabels, pattern: /data-local-impression=/g }),
    DEFAULT_INPUT.entries.length,
  );
});

test("storage copy waits for the first commit and retained waits for the last save", () => {
  assert.doesNotMatch(
    _render({ frame: 54 }),
    /aria-label="Saved on this device"/,
  );
  assert.match(_render({ frame: 55 }), /aria-label="Saved on this device"/);
  assert.doesNotMatch(_render({ frame: 107 }), /aria-label="Entries retained"/);
  assert.match(_render({ frame: 108 }), /aria-label="Entries retained"/);
  // Group emphasis is active inside f112-119 and gone afterwards.
  const emphasis = (frame: number): number => {
    const match = _render({ frame }).match(
      /data-ledger-emphasis="true"[^>]*opacity="([^"]+)"/u,
    );
    return match ? Number(match[1]) : 0;
  };
  assert.ok(emphasis(116) > 0, "emphasis painted mid-window");
  assert.equal(emphasis(120), 0, "no emphasis after f119");
  assert.equal(emphasis(150), 0);
});

test("the schedule holds under every theme extreme and finishes by f150", () => {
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
  const rows = [
    ...STOCK_THEME_EXTREMES,
    ...makeStockTextExtremes({ fontSizeSteps: [], textRoles: [] }),
    anticipating,
    heaviest,
  ];
  rows.forEach((extreme) => {
    const at36 = _render({ frame: 36, extreme });
    assert.match(
      at36,
      /data-connection="unavailable"/,
      `${extreme.name}: offline at f36`,
    );
    assert.equal(
      _count({
        markup: _render({ frame: 54, extreme }),
        pattern: /data-local-impression=/g,
      }),
      0,
      `${extreme.name}: no impression at f54`,
    );
    assert.equal(
      _count({
        markup: _render({ frame: 55, extreme }),
        pattern: /data-local-impression=/g,
      }),
      1,
      `${extreme.name}: first impression at f55`,
    );
    const settled = _render({ frame: 150, extreme });
    assert.equal(
      _count({ markup: settled, pattern: /data-local-impression=/g }),
      DEFAULT_INPUT.entries.length,
      `${extreme.name}: complete by f150`,
    );
  });
});
