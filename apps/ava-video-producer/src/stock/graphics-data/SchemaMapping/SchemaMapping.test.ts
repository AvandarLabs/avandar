import assert from "node:assert/strict";
import test from "node:test";
import { JSDOM } from "jsdom";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { makeResolvedVideoThemeFromSource } from "../../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import { BUILT_IN_VIDEO_THEMES } from "../../../videoTheme/makeVideoThemeLibraryFromDocuments/makeVideoThemeLibraryFromDocuments";
import { makeVideoMotionFromTokens } from "../../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import { TextContrast } from "../../../videoTheme/TextContrast/TextContrast";
import { VideoThemeProvider } from "../../../videoTheme/VideoThemeProvider/VideoThemeProvider";
import { VideoThemeSnapshots } from "../../../videoTheme/VideoThemeSnapshots/VideoThemeSnapshots";
import {
  SCHEMA_MAPPING_DEFAULT_INPUT as DEFAULT_INPUT,
  schemaMappingChangedInput,
} from "../../presets/SchemaMapping/SchemaMapping.fixtures";
import { StockGraphic } from "../../StockGraphic/StockGraphic";
import { getRenderedTextFitReport } from "../../textFit/getRenderedTextFitReport/getRenderedTextFitReport";
import { getMappingLayoutFromFrame } from "./MappingRow/getMappingLayoutFromFrame";
import type { VideoThemeSource } from "../../../videoTheme/videoTheme.types";
import type { SchemaMappingInput } from "../../presets/SchemaMapping/SchemaMapping.schema";

const ROW_Y = [242, 310, 378, 446] as const;
const CONTACTS = [55, 74, 93, 112] as const;
const HIGHLIGHTS = [40, 59, 78, 97] as const;
const THREE_HIGHLIGHTS = [40, 51, 62] as const;

const CONSUMER_INPUT: SchemaMappingInput = {
  mappings: [
    { source: "case_id", target: "Identifier", type: "string" },
    { source: "district_name", target: "District", type: "string" },
    { source: "onset_date", target: "Onset", type: "date" },
  ],
  sourceLabel: "Source columns",
  targetLabel: "Case attributes",
  showChecks: true,
};

const MAX_INPUT: SchemaMappingInput = {
  mappings: ["alpha", "bravo", "gamma", "delta"].map((word, index) => {return {
    source: `source_field_${word}`,
    target: `target_field_${index + 1}`,
    type: "datetime",
  }}),
  sourceLabel: "Source fields",
  targetLabel: "Unified fields",
  showChecks: true,
};

function _tempoSource(tempo: number): VideoThemeSource {
  return {
    library: BUILT_IN_VIDEO_THEMES,
    themeId: "classic",
    scope: {
      patches: [{ other: { video: { atomic: { tempo: { md: tempo } } } } }],
    },
  };
}

function _render({
  frame,
  input,
  source,
}: Readonly<{
  frame: number;
  input?: SchemaMappingInput;
  source?: VideoThemeSource;
}>): string {
  const graphic = createElement(StockGraphic, {
    preset: "schema-mapping", input, frame });
  if (!source) {
    return renderToStaticMarkup(graphic);
  }
  const provider = createElement(VideoThemeProvider, {
    source, element: "none", children: graphic });
  return renderToStaticMarkup(provider);
}

function _effectiveOpacity(element: Element): number {
  const own = Number(element.getAttribute("opacity") ?? 1);
  const parent = element.parentElement;
  return parent ? own * _effectiveOpacity(parent) : own;
}

function _portFill({
  fragment,
  cx,
  y,
}: Readonly<{ fragment: DocumentFragment; cx: number; y: number }>): string {
  const circle = fragment.querySelector(`circle[cx="${cx}"][cy="${y}"][r="5"]`);
  assert.ok(circle, `port at ${cx},${y}`);
  return circle.getAttribute("fill") ?? "";
}

let _accentByRowCache: readonly string[] = [];

function _accentByRow(): readonly string[] {
  if (_accentByRowCache.length === 0) {
    const fragment = JSDOM.fragment(_render({ frame: 150 }));
    _accentByRowCache = ROW_Y.map((y) => {
      return _portFill({ fragment, cx: 598, y });
    });
  }
  return _accentByRowCache;
}

type RowStateResult = {
  ring: boolean;
  check: boolean;
  targetAccent: boolean;
  sourceAccent: boolean;
  dashOffset: number;
  edgeOpacity: number;
};

function _rowState({
  fragment,
  row,
}: Readonly<{ fragment: DocumentFragment; row: number }>): RowStateResult {
  const y = ROW_Y[row]!;
  const rings = fragment.querySelectorAll(`circle[cx="480"][cy="${y}"]`);
  const ring = [...rings].some((el) => {return _effectiveOpacity(el) > 0});
  const paths = [...fragment.querySelectorAll("path")];
  const check = paths.some((path) => {
    return (
      path.getAttribute("d")?.startsWith(`M475 ${y} `) &&
      _effectiveOpacity(path) > 0
    );
  });
  const edge = paths.find((path) => {
    return path.getAttribute("d")?.startsWith(`M362,${y} `);
  });
  assert.ok(edge, `edge for row ${row}`);
  const accents = _accentByRow();
  return {
    ring,
    check,
    targetAccent: _portFill({ fragment, cx: 598, y }) === accents[row],
    sourceAccent: _portFill({ fragment, cx: 362, y }) === accents[row],
    dashOffset: Number(edge.getAttribute("stroke-dashoffset")),
    edgeOpacity: Number(edge.getAttribute("opacity")),
  };
}

function _fragmentAt({
  frame,
  input,
}: Readonly<{ frame: number; input?: SchemaMappingInput }>) {
  return JSDOM.fragment(_render({ frame, input }));
}

function _assertGateSweep({
  input,
  highlights,
  from,
  to,
}: Readonly<{
  input?: SchemaMappingInput;
  highlights: readonly number[];
  from: number;
  to: number;
}>): void {
  for (let frame = from; frame <= to; frame++) {
    const fragment = _fragmentAt({ frame, input });
    highlights.forEach((highlight, row) => {
      const state = _rowState({ fragment, row });
      const complete = frame >= highlight + 15;
      assert.equal(state.ring, complete, `ring row ${row} at f${frame}`);
      assert.equal(state.check, complete, `check row ${row} at f${frame}`);
      assert.equal(
        state.targetAccent,
        complete,
        `target port row ${row} at f${frame}`,
      );
      assert.equal(
        state.dashOffset === 0,
        complete,
        `edge row ${row} at f${frame} dash ${state.dashOffset}`,
      );
      assert.equal(
        state.sourceAccent,
        frame >= highlight,
        `source port row ${row} at f${frame}`,
      );
    });
  }
}

test("no row shows a ring, check or accented target port before its own contact", () => {
  _assertGateSweep({ highlights: HIGHLIGHTS, from: 28, to: 165 });
});

test("no three-row row shows a ring, check or accent before its f55/66/77 contact", () => {
  _assertGateSweep({
    input: CONSUMER_INPUT,
    highlights: THREE_HIGHLIGHTS,
    from: 28,
    to: 90,
  });
});

test("only the first pair is complete at f69 in any seek order", () => {
  const frames = [150, 69, 28, 112, 54, 55, 73, 74, 92, 93, 111, 112];
  frames.forEach((frame) => {
    const fragment = _fragmentAt({ frame });
    ROW_Y.forEach((_, row) => {
      const state = _rowState({ fragment, row });
      const complete = frame >= CONTACTS[row]!;
      assert.equal(state.ring, complete, `ring row ${row} at f${frame}`);
      assert.equal(state.check, complete, `check row ${row} at f${frame}`);
    });
  });
});

test("the layout helper puts highlight, trace and contact on one tempo-scaled clock", () => {
  const classic = makeResolvedVideoThemeFromSource({
    library: BUILT_IN_VIDEO_THEMES,
    themeId: "classic",
  });
  const motion = makeVideoMotionFromTokens(classic.semantic.motion);
  const clocks = [
    { count: 4, contacts: CONTACTS, highlights: HIGHLIGHTS },
    { count: 3, contacts: [55, 66, 77], highlights: THREE_HIGHLIGHTS },
  ] as const;
  clocks.forEach(({ count, contacts, highlights }) => {
    contacts.forEach((contact, index) => {
      const base = { index, count, accent: "#51a7ff", left: 64,
        tokens: classic.semantic, motion };
      const before = getMappingLayoutFromFrame({
        ...base,
        frame: contact - 1,
      });
      assert.equal(before.y, ROW_Y[index]!);
      assert.equal(before.sourceX, 362);
      assert.equal(before.highlightAt, highlights[index]!);
      assert.equal(before.traceAt, highlights[index]! + 4);
      assert.equal(before.traceDuration, 11);
      assert.equal(before.contactAt, contact);
      assert.equal(before.isComplete, false);
      const at = getMappingLayoutFromFrame({ ...base, frame: contact });
      assert.equal(at.isComplete, true);
    });
  });
});

test("slow and fast tempo move the painted contact and the gate together", () => {
  const cases = [
    { source: _tempoSource(0.8), contacts: [58, 77, 96, 115] },
    { source: _tempoSource(1.25), contacts: [53, 72, 91, 110] },
  ] as const;
  cases.forEach(({ source, contacts }) => {
    contacts.forEach((contact, row) => {
      const renderAt = (frame: number) => {
        return _rowState({
          fragment: JSDOM.fragment(_render({ frame, source })),
          row,
        });
      };
      const before = renderAt(contact - 1);
      assert.equal(before.ring, false, `row ${row} before f${contact}`);
      assert.equal(before.targetAccent, false);
      assert.ok(before.dashOffset > 0);
      const at = renderAt(contact);
      assert.equal(at.ring, true, `row ${row} at f${contact}`);
      assert.equal(at.check, true);
      assert.equal(at.targetAccent, true);
      assert.equal(at.dashOffset, 0);
    });
    const consumer = _rowState({
      fragment: JSDOM.fragment(
        _render({ frame: 12 + 0.85 * 81, input: CONSUMER_INPUT, source }),
      ),
      row: 2,
    });
    assert.equal(consumer.ring, true, "three-row x290 ring at this tempo");
    assert.equal(consumer.check, true);
    assert.equal(consumer.dashOffset, 0);
  });
});

test("panels and rows have settled by f39", () => {
  const fragment = _fragmentAt({ frame: 39 });
  const texts = [...fragment.querySelectorAll("text")];
  const copies = [
    DEFAULT_INPUT.sourceLabel,
    DEFAULT_INPUT.targetLabel,
    ...DEFAULT_INPUT.mappings.flatMap((m) => {
      return [m.source, m.target, m.type];
    }),
  ];
  copies.forEach((copy) => {
    const element = texts.find((text) => {return text.textContent === copy});
    assert.ok(element, copy);
    assert.equal(_effectiveOpacity(element), 1, copy);
  });
});

test("completed rails quiet below their tracing opacity while pairing remains", () => {
  const tracing = _rowState({ fragment: _fragmentAt({ frame: 50 }), row: 0 });
  assert.equal(tracing.edgeOpacity, 0.7);
  const settled = _rowState({ fragment: _fragmentAt({ frame: 150 }), row: 0 });
  assert.ok(settled.edgeOpacity > 0);
  assert.ok(settled.edgeOpacity < tracing.edgeOpacity);
  assert.equal(settled.ring, true);
  assert.equal(settled.targetAccent, true);
  assert.equal(settled.sourceAccent, true);
});

test("checks off with one row shows one completed ring, one path and zero checks", () => {
  const before = _fragmentAt({ frame: 54, input: schemaMappingChangedInput });
  assert.equal(_rowState({ fragment: before, row: 0 }).ring, false);
  assert.equal(_rowState({ fragment: before, row: 0 }).targetAccent, false);
  [55, 150].forEach((frame) => {
    const fragment = _fragmentAt({
      frame,
      input: schemaMappingChangedInput,
    });
    const state = _rowState({ fragment, row: 0 });
    assert.equal(state.ring, true, `ring at f${frame}`);
    assert.equal(state.dashOffset, 0, `edge at f${frame}`);
    assert.equal(state.targetAccent, true, `target port at f${frame}`);
    assert.equal(state.check, false, `checks at f${frame}`);
    const edges = fragment.querySelectorAll('path[pathLength="1"]');
    assert.equal(edges.length, 1, `paths at f${frame}`);
  });
});

test("all three consumer pairs are complete before the camera crops read them", () => {
  // Samples are min(settle, 12 + 0.85 * beat) at the x290/x660 keys.
  const frames = [80, 81, 12 + 0.85 * 81, 12 + 0.85 * 103, 12 + 0.85 * 150];
  frames.forEach((frame) => {
    const fragment = _fragmentAt({ frame, input: CONSUMER_INPUT });
    [0, 1, 2].forEach((row) => {
      const state = _rowState({ fragment, row });
      assert.equal(state.ring, true, `ring row ${row} at f${frame}`);
      assert.equal(state.check, true, `check row ${row} at f${frame}`);
      assert.equal(state.dashOffset, 0, `edge row ${row} at f${frame}`);
    });
  });
});

test("type ink keeps 4.5 contrast on the row fill in classic and avandar", () => {
  (["classic", "avandar"] as const).forEach((themeId) => {
    const source = { library: BUILT_IN_VIDEO_THEMES, themeId };
    const fragment = JSDOM.fragment(_render({ frame: 150, source }));
    const rowRect = fragment.querySelector('rect[width="262"][height="46"]');
    assert.ok(rowRect, themeId);
    const rowFill = rowRect.getAttribute("fill") ?? "";
    const allTexts = [...fragment.querySelectorAll("text")];
    const types = allTexts.filter((t) => {return t.getAttribute("text-anchor") === "end"});
    assert.equal(types.length, 4, themeId);
    types.forEach((text) => {
      const ratio = TextContrast.getContrastRatioFromColors({
        foreground: text.getAttribute("fill") ?? "",
        background: rowFill,
      });
      assert.ok(
        ratio >= 4.5,
        `${themeId} ${text.textContent} fill ${text.getAttribute("fill")} on ${rowFill} was ${ratio}`,
      );
      assert.equal(text.getAttribute("font-size"), "16", themeId);
    });
  });
});

test("target names and types occupy disjoint slots at maximum length", () => {
  const theme = VideoThemeSnapshots.fromLibrary({
    library: BUILT_IN_VIDEO_THEMES,
    themeId: "figtree-studio",
  });
  MAX_INPUT.mappings.forEach((mapping) => {
    assert.equal(mapping.source.length, 18);
    assert.equal(mapping.target.length, 14);
    assert.equal(mapping.type.length, 8);
  });
  const report = getRenderedTextFitReport({
    request: { preset: "schema-mapping", input: MAX_INPUT },
    theme,
  });
  assert.equal(report.ok, true, JSON.stringify(report.issues));
  MAX_INPUT.mappings.forEach((_, index) => {
    const target = report.layouts[`mappings.${index}.target`];
    const type = report.layouts[`mappings.${index}.type`];
    assert.ok(target?.profile === "generic", `target ${index}`);
    assert.ok(type?.profile === "generic", `type ${index}`);
    assert.equal(type.slot.tokenPath, "text.graphic.secondary");
    const targetBounds = target.slot.availableBounds;
    const typeBounds = type.slot.availableBounds;
    assert.ok(targetBounds && typeBounds, `bounds ${index}`);
    assert.ok(
      targetBounds.x + targetBounds.width <= typeBounds.x,
      `slots overlap at row ${index}: ${JSON.stringify(targetBounds)} ${JSON.stringify(typeBounds)}`,
    );
    const targetInkEnd = target.slot.x + target.width;
    const typeInkStart = type.slot.x - type.width;
    assert.ok(
      targetInkEnd < typeInkStart,
      `ink collides at row ${index}: end ${targetInkEnd} start ${typeInkStart}`,
    );
  });
});
