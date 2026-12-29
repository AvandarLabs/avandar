import assert from "node:assert/strict";
import test from "node:test";
import { JSDOM } from "jsdom";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { makeResolvedVideoThemeFromSource } from "../../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import { makeVideoMotionFromTokens } from "../../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import { BUILT_IN_VIDEO_THEMES } from "../../../videoTheme/makeVideoThemeLibraryFromDocuments/makeVideoThemeLibraryFromDocuments";
import { TextContrast } from "../../../videoTheme/TextContrast/TextContrast";
import { VideoThemeProvider } from "../../../videoTheme/VideoThemeProvider/VideoThemeProvider";
import { VideoThemeSnapshots } from "../../../videoTheme/VideoThemeSnapshots/VideoThemeSnapshots";
import { schemaMappingChangedInput } from "../../presets/SchemaMapping/SchemaMapping.fixtures";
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
  mappings: [
    { source: "source_field_alpha", target: "target_field_1", type: "date" },
    { source: "source_field_bravo", target: "target_field_2", type: "date" },
    { source: "source_field_gamma", target: "target_field_3", type: "date" },
    { source: "source_field_delta", target: "target_field_4", type: "date" },
  ],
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
  const provider = createElement(VideoThemeProvider, {
    source,
    element: "none",
    children: graphic,
  });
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
  return circle?.getAttribute("fill") ?? "";
}

const CLASSIC_THEME = makeResolvedVideoThemeFromSource({
  library: BUILT_IN_VIDEO_THEMES,
  themeId: "classic",
});
const ROW_ACCENTS = ROW_Y.map((_, row) => {
  return row % 2
    ? CLASSIC_THEME.semantic.color.accentAlt
    : CLASSIC_THEME.semantic.color.accent;
});

function _rowState({
  fragment,
  row,
}: Readonly<{ fragment: DocumentFragment; row: number }>) {
  const y = ROW_Y[row]!;
  const rings = fragment.querySelectorAll(`circle[cx="480"][cy="${y}"]`);
  const ring = [...rings].some((el) => {
    return _effectiveOpacity(el) > 0;
  });
  const paths = [...fragment.querySelectorAll("path")];
  const check = paths.some((path) => {
    return (
      path.getAttribute("d")?.startsWith(`M475 ${y} `) &&
      _effectiveOpacity(path) > 0
    );
  });
  const edge = fragment.querySelector(`path[d^="M362,${y} "]`);
  const offset = edge?.getAttribute("stroke-dashoffset");
  assert.ok(!edge || offset, `the row ${row} edge states no dash offset`);
  return {
    ring,
    check,
    targetAccent: _portFill({ fragment, cx: 598, y }) === ROW_ACCENTS[row],
    sourceAccent: _portFill({ fragment, cx: 362, y }) === ROW_ACCENTS[row],
    dashOffset: edge ? Number(offset) : undefined,
    edgeOpacity: Number(edge?.getAttribute("opacity") ?? 0),
  };
}

function _assertRowGate({
  fragment,
  frame,
  row,
  highlight,
}: Readonly<{
  fragment: DocumentFragment;
  frame: number;
  row: number;
  highlight: number;
}>): void {
  const s = _rowState({ fragment, row });
  const contact = highlight + 15;
  const complete = frame >= contact;
  assert.equal(s.ring, complete, `ring row ${row} at f${frame}`);
  assert.equal(s.check, complete, `check row ${row} at f${frame}`);
  assert.equal(s.targetAccent, complete, `target row ${row} f${frame}`);
  assert.equal(s.dashOffset === 0, complete, `edge row ${row} f${frame}`);
  assert.equal(s.sourceAccent, frame >= highlight, `row ${row} f${frame}`);
  if (!complete) {
    const opacity = frame > highlight + 4 ? 0.7 : 0;
    assert.equal(s.edgeOpacity, opacity, `edge row ${row} f${frame}`);
  }
  if (frame >= contact + 11) {
    const quiet = s.edgeOpacity > 0 && s.edgeOpacity < 0.7;
    assert.ok(quiet, `quiet ${row} f${frame}`);
  }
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
    const fragment = JSDOM.fragment(_render({ frame, input }));
    highlights.forEach((highlight, row) => {
      _assertRowGate({ fragment, row, highlight, frame });
    });
    if (frame === 39) {
      const texts = [...fragment.querySelectorAll("text")];
      texts.forEach((text) => {
        assert.equal(_effectiveOpacity(text), 1, text.textContent ?? "text");
      });
    }
  }
}

test("no row shows a ring, check or accented target port before its contact; only row 0 at f69", () => {
  _assertGateSweep({ highlights: HIGHLIGHTS, from: 28, to: 165 });
});

test("no three-row row shows a ring, check or accent before its f55/66/77 contact", () => {
  _assertGateSweep({
    input: CONSUMER_INPUT,
    highlights: THREE_HIGHLIGHTS,
    from: 28,
    to: 90,
  });
  _assertGateSweep({
    input: { ...CONSUMER_INPUT, mappings: CONSUMER_INPUT.mappings.slice(0, 2) },
    highlights: [40, 59],
    from: 28,
    to: 90,
  });
});

test("the layout helper puts highlight, trace and contact on one tempo-scaled clock", () => {
  const motion = makeVideoMotionFromTokens(CLASSIC_THEME.semantic.motion);
  const clocks = [
    { count: 4, contacts: CONTACTS, highlights: HIGHLIGHTS },
    { count: 3, contacts: [55, 66, 77], highlights: THREE_HIGHLIGHTS },
    { count: 2, contacts: [55, 74], highlights: [40, 59] },
  ] as const;
  clocks.forEach(({ count, contacts, highlights }) => {
    contacts.forEach((contact, index) => {
      const base = {
        index,
        numMappings: count,
        accent: "#51a7ff",
        left: 64,
        tokens: CLASSIC_THEME.semantic,
        motion,
      };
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
        const fragment = JSDOM.fragment(_render({ frame, source }));
        return _rowState({ fragment, row });
      };
      const before = renderAt(contact - 1);
      assert.equal(before.ring, false, `row ${row} before f${contact}`);
      assert.equal(before.targetAccent, false);
      assert.ok(before.dashOffset !== undefined, `no edge before f${contact}`);
      assert.ok(before.dashOffset > 0 && before.dashOffset < 1);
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

test("checks off with one row shows one completed ring, one path and zero checks", () => {
  const before = JSDOM.fragment(
    _render({ frame: 54, input: schemaMappingChangedInput }),
  );
  assert.equal(_rowState({ fragment: before, row: 0 }).ring, false);
  assert.equal(_rowState({ fragment: before, row: 0 }).targetAccent, false);
  [55, 150].forEach((frame) => {
    const fragment = JSDOM.fragment(
      _render({ frame, input: schemaMappingChangedInput }),
    );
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
  const frames = [80, 81, 12 + 0.85 * 81, 12 + 0.85 * 103, 12 + 0.85 * 150];
  frames.forEach((frame) => {
    const svg = _render({ frame, input: CONSUMER_INPUT });
    const fragment = JSDOM.fragment(svg);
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
    const types = allTexts.filter((t) => {
      return t.getAttribute("text-anchor") === "end";
    });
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
      assert.equal(text.getAttribute("font-size"), "12", themeId);
    });
  });
});

test("maximum names with wide uppercase types fit disjoint slots in every theme", () => {
  const wideTypes = [
    "DATETIME",
    "NUMERIC",
    "BOOLEAN",
    "VARCHAR",
    "INTEGER",
    "CURRENCY",
    "geometry",
    "MMMMMMMM",
  ];
  const inputs = [wideTypes.slice(0, 4), wideTypes.slice(4)].map((types) => {
    return {
      ...MAX_INPUT,
      mappings: MAX_INPUT.mappings.map((m, i) => {
        return { ...m, type: types[i]! };
      }),
    };
  });
  (["classic", "avandar", "figtree-studio", "inter-studio"] as const).forEach(
    (themeId) => {
      const theme = VideoThemeSnapshots.fromLibrary({
        library: BUILT_IN_VIDEO_THEMES,
        themeId,
      });
      inputs.forEach((input) => {
        const report = getRenderedTextFitReport({
          request: { preset: "schema-mapping", input },
          theme,
        });
        assert.ok(report.ok, `${themeId} ${JSON.stringify(report.issues)}`);
      });
    },
  );
  const studio = VideoThemeSnapshots.fromLibrary({
    library: BUILT_IN_VIDEO_THEMES,
    themeId: "figtree-studio",
  });
  const report = getRenderedTextFitReport({
    request: { preset: "schema-mapping", input: inputs[0]! },
    theme: studio,
  });
  inputs[0]!.mappings.forEach((_, index) => {
    const target = report.layouts[`mappings.${index}.target`];
    const type = report.layouts[`mappings.${index}.type`];
    assert.ok(target?.profile === "generic", `target ${index}`);
    assert.ok(type?.profile === "generic", `type ${index}`);
    assert.equal(type.slot.tokenPath, "text.graphic.detail");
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
