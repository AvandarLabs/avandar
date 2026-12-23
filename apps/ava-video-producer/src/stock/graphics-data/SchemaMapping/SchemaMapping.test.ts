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
  SCHEMA_MAPPING_DEFAULT_INPUT,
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
    preset: "schema-mapping",
    input,
    frame,
  });
  if (!source) {
    return renderToStaticMarkup(graphic);
  }
  return renderToStaticMarkup(
    createElement(VideoThemeProvider, {
      source,
      element: "none",
      children: graphic,
    }),
  );
}

function _effectiveOpacity(element: Element): number {
  let opacity = 1;
  let current: Element | null = element;
  while (current) {
    const value = current.getAttribute("opacity");
    if (value !== null) {
      opacity *= Number(value);
    }
    current = current.parentElement;
  }
  return opacity;
}

function _portFill({
  fragment,
  cx,
  y,
}: Readonly<{ fragment: DocumentFragment; cx: number; y: number }>): string {
  const circle = fragment.querySelector(
    `circle[cx="${cx}"][cy="${y}"][r="5"]`,
  );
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
  const ring = [...rings].some((ringElement) => {
    return _effectiveOpacity(ringElement) > 0;
  });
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

test("no row shows a ring, check or accented target port before its own contact", () => {
  for (let frame = 28; frame <= 165; frame++) {
    const fragment = _fragmentAt({ frame });
    ROW_Y.forEach((y, row) => {
      const state = _rowState({ fragment, row });
      const complete = frame >= CONTACTS[row]!;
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
        frame >= HIGHLIGHTS[row]!,
        `source port row ${row} at f${frame}`,
      );
    });
  }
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
  const at69 = _fragmentAt({ frame: 69 });
  assert.equal(_rowState({ fragment: at69, row: 0 }).dashOffset, 0);
  assert.ok(_rowState({ fragment: at69, row: 1 }).dashOffset > 0);
  assert.ok(_rowState({ fragment: at69, row: 2 }).dashOffset > 0);
  assert.ok(_rowState({ fragment: at69, row: 3 }).dashOffset > 0);
});

test("the layout helper puts highlight, trace and contact on one tempo-scaled clock", () => {
  const classic = makeResolvedVideoThemeFromSource({
    library: BUILT_IN_VIDEO_THEMES,
    themeId: "classic",
  });
  const motion = makeVideoMotionFromTokens(classic.semantic.motion);
  ROW_Y.forEach((y, index) => {
    const base = {
      index,
      accent: "#51a7ff",
      left: 64,
      tokens: classic.semantic,
      motion,
    };
    const before = getMappingLayoutFromFrame({
      ...base,
      frame: CONTACTS[index]! - 1,
    });
    assert.equal(before.y, y);
    assert.equal(before.sourceX, 362);
    assert.equal(before.highlightAt, HIGHLIGHTS[index]!);
    assert.equal(before.traceAt, HIGHLIGHTS[index]! + 4);
    assert.equal(before.traceDuration, 11);
    assert.equal(before.contactAt, CONTACTS[index]!);
    assert.equal(before.isComplete, false);
    const at = getMappingLayoutFromFrame({
      ...base,
      frame: CONTACTS[index]!,
    });
    assert.equal(at.isComplete, true);
  });
});

test("slow and fast tempo move the painted contact and the gate together", () => {
  const cases = [
    { source: _tempoSource(0.8), before: 57, at: 58 },
    { source: _tempoSource(1.25), before: 52, at: 53 },
  ] as const;
  cases.forEach(({ source, before, at }) => {
    const beforeState = _rowState({
      fragment: JSDOM.fragment(_render({ frame: before, source })),
      row: 0,
    });
    assert.equal(beforeState.ring, false);
    assert.equal(beforeState.targetAccent, false);
    assert.ok(beforeState.dashOffset > 0);
    const atState = _rowState({
      fragment: JSDOM.fragment(_render({ frame: at, source })),
      row: 0,
    });
    assert.equal(atState.ring, true);
    assert.equal(atState.check, true);
    assert.equal(atState.targetAccent, true);
    assert.equal(atState.dashOffset, 0);
  });
});

test("panels and rows have settled by f39", () => {
  const fragment = _fragmentAt({ frame: 39 });
  const texts = [...fragment.querySelectorAll("text")];
  const copies = [
    SCHEMA_MAPPING_DEFAULT_INPUT.sourceLabel,
    SCHEMA_MAPPING_DEFAULT_INPUT.targetLabel,
    ...SCHEMA_MAPPING_DEFAULT_INPUT.mappings.flatMap((mapping) => {
      return [mapping.source, mapping.target, mapping.type];
    }),
  ];
  copies.forEach((copy) => {
    const element = texts.find((text) => {
      return text.textContent === copy;
    });
    assert.ok(element, copy);
    assert.equal(_effectiveOpacity(element), 1, copy);
  });
});

test("completed rails quiet below their tracing opacity while pairing remains", () => {
  const tracing = _rowState({ fragment: _fragmentAt({ frame: 50 }), row: 0 });
  assert.equal(tracing.edgeOpacity, 0.7);
  const settled = _rowState({
    fragment: _fragmentAt({ frame: 150 }),
    row: 0,
  });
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
    const checkPaths = [...fragment.querySelectorAll("path")].filter(
      (path) => {
        return path.getAttribute("d")?.startsWith("M475 ");
      },
    );
    assert.equal(checkPaths.length, 0, `checks at f${frame}`);
  });
});

test("all three consumer pairs are complete before the camera crops read them", () => {
  // Continuity samples stock at 12 + 0.85 * beat frame: the studies reach
  // x290 at beat 81 and x660 at beat 150; ontology-motion at beats 103/175.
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
    const typeTexts = [...fragment.querySelectorAll("text")].filter((text) => {
      return text.getAttribute("text-anchor") === "end";
    });
    assert.equal(typeTexts.length, 4, themeId);
    typeTexts.forEach((text) => {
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
