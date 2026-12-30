import assert from "node:assert/strict";
import test from "node:test";
import daylightDocument from "../../../../themes/avandar-daylight.theme.json";
import nightDocument from "../../../../themes/avandar-night.theme.json";
import paperDocument from "../../../../themes/folio.theme.json";
import copperDocument from "../../../../themes/meridian.theme.json";
import charcoalDocument from "../../../../themes/soundings.theme.json";
import { getStockRequestTextFitReport } from "../../../showcase/textFit/getStockRequestTextFitReport";
import { stockRequestSchema } from "../../../stock/contracts/stockRequestSchema/stockRequestSchema";
import { readStock, type StockDrawing } from "../../../stock/graphics-data/DataPipeline/__tests__/stockDrawing";
import { stockContracts } from "../../../stock/registry/stockContracts";
import { getRenderedTextFitReport } from "../../../stock/textFit/getRenderedTextFitReport/getRenderedTextFitReport";
import { ThemeDrafts } from "../../../videoThemeEditor/ThemeDrafts/ThemeDrafts";
import { makeDraftThemeTargetFromLibrary } from "../../makeDraftThemeTargetFromLibrary/makeDraftThemeTargetFromLibrary";
import { makeResolvedVideoThemeFromLibrary } from "../../makeResolvedVideoThemeFromLibrary/makeResolvedVideoThemeFromLibrary";
import {
  ATLAS_PRESET_THEME_IDS,
  BUILT_IN_VIDEO_THEME_IDS,
  BUILT_IN_VIDEO_THEMES,
  DEFAULT_VIDEO_THEME_SOURCE,
  makeVideoThemeLibraryFromDocuments,
} from "../../makeVideoThemeLibraryFromDocuments/makeVideoThemeLibraryFromDocuments";
import { TextContrast } from "../../TextContrast/TextContrast";
import { VideoThemeSchemas } from "../../VideoThemeSchemas/VideoThemeSchemas";
import { VideoThemeSnapshots, type VideoThemeSnapshot } from "../../VideoThemeSnapshots/VideoThemeSnapshots";
import type { StockPresetId } from "../../../stock/contracts/StockContract.types";
import type { ResolvedVideoTheme, VideoThemePatch } from "../../videoTheme.types";

const PRESETS = [
  { document: daylightDocument, ground: "#eff4fb", surface: "#ffffff", text: "#102a43", accent: "#0b4aea", font: "figtreeStudio", parent: "figtree-studio" },
  { document: nightDocument, ground: "#0c2136", surface: "#243b53", text: "#f8fafc", accent: "#75baff", font: "figtreeStudio", parent: "avandar" },
  { document: paperDocument, ground: "#f5f5f1", surface: "#fdfdfb", text: "#102a43", accent: "#115b48", font: "figtreeStudio", parent: "avandar" },
  { document: charcoalDocument, ground: "#25272c", surface: "#2d3138", text: "#e3e7ef", accent: "#afdb9a", font: "inter", parent: "avandar" },
  { document: copperDocument, ground: "#161725", surface: "#161725", text: "#f0f0f7", accent: "#ffb985", font: "figtreeStudio", parent: "avandar" },
] as const;

const APPROVED_PAIRS = [
  { themeId: "avandar-night", preset: "data-pipeline" },
  { themeId: "folio", preset: "source-merge" },
  { themeId: "soundings", preset: "schema-mapping" },
  { themeId: "meridian", preset: "metric-counter" },
  { themeId: "avandar-night", preset: "metric-counter" },
  { themeId: "avandar-night", preset: "word-reveal" },
  { themeId: "avandar-night", preset: "decision-fork" },
] as const;

const APPROVED_OVERRIDES: ReadonlyArray<{
  themeId: string;
  preset: StockPresetId;
  patch: VideoThemePatch;
}> = [
  {
    themeId: "avandar-night",
    preset: "data-pipeline",
    patch: {
      components: {
        Panel: { defaultProps: { fill: "$color.ground", strokeWidth: 0 } },
        DataPipeline: {
          defaultProps: {
            activeTintAlpha: 0.085,
            activeStrokeWidth: 2,
            activeStrokeAlpha: 0.45,
            iconFillAlpha: 0.04,
            iconStrokeAlpha: 0,
          },
        },
      },
      other: { video: { semantic: { text: { graphic: { eyebrow: { color: "$color.textMuted" } } } } } },
    },
  },
  {
    themeId: "folio",
    preset: "source-merge",
    patch: {
      components: {
        Panel: { defaultProps: { fill: "$color.surface", strokeWidth: 1.3 } },
        Edge: { defaultProps: { strokeWidth: 3 } },
        SourceMerge: {
          defaultProps: {
            chipFillAlpha: 0.08,
            edgeAlpha: 0.9,
            outEdgeAlpha: 1,
            outEdgeWidth: 4.5,
            barHeight: 8,
            barAlpha: 1,
          },
        },
      },
    },
  },
  {
    themeId: "soundings",
    preset: "schema-mapping",
    patch: {
      components: {
        Edge: { defaultProps: { strokeWidth: 3 } },
        SchemaMapping: {
          defaultProps: {
            edgeAlpha: 1,
            dividerWidth: 1.6,
            checkSize: 11,
            ringAlpha: 0.8,
            ringStrokeWidth: 1.5,
          },
        },
      },
    },
  },
  {
    themeId: "meridian",
    preset: "metric-counter",
    patch: {
      components: {
        Panel: { defaultProps: { fill: "$color.ground", strokeWidth: 0 } },
        Pill: { defaultProps: { strokeAlpha: 0, fillAlpha: 0 } },
      },
      other: { video: { semantic: { text: { graphic: { eyebrow: { color: "$color.textMuted" }, figure: { color: "$color.accent" } } } } } },
    },
  },
];

function _snapshot(themeId: string): VideoThemeSnapshot {
  assert.ok(BUILT_IN_VIDEO_THEMES.has(themeId), `${themeId} is bundled`);
  return VideoThemeSnapshots.fromLibrary({
    library: BUILT_IN_VIDEO_THEMES,
    themeId,
  });
}

function _theme({
  themeId,
  preset,
}: { themeId: string; preset?: string }): ResolvedVideoTheme {
  return VideoThemeSnapshots.toResolvedTheme({
    snapshot: _snapshot(themeId),
    overrideIds: preset ? [preset] : [],
  });
}

function _drawing(
  options: Readonly<{ themeId: string; preset: StockPresetId; frame: number }>,
): StockDrawing {
  _snapshot(options.themeId);
  return readStock({
    request: stockRequestSchema.parse({ preset: options.preset }),
    frame: options.frame,
    extreme: { name: options.themeId, themeId: options.themeId, patches: [] },
  });
}

PRESETS.forEach(({ document, ground, surface, text, accent, font, parent }) => {
  test(`Atlas presets: ${document.id} is protected with its approved palette and type`, () => {
    const expected = VideoThemeSchemas.parseVideoThemeDocument(document);
    const builtInIds: readonly string[] = BUILT_IN_VIDEO_THEME_IDS;
    assert.ok(builtInIds.includes(document.id));
    assert.deepEqual(BUILT_IN_VIDEO_THEMES.get(document.id), expected);
    assert.equal(expected.extends, parent);
    const theme = _theme({ themeId: document.id });
    assert.deepEqual(
      {
        ground: theme.semantic.color.ground,
        surface: theme.semantic.color.surface,
        text: theme.semantic.color.text,
        accent: theme.semantic.color.accent,
        font: theme.semantic.text.graphic.heading.fontId,
      },
      { ground, surface, text, accent, font },
    );
    const attemptedReplacement = { ...expected, label: "Custom replacement" };
    const library = makeVideoThemeLibraryFromDocuments([attemptedReplacement]);
    assert.equal(
      library.get(document.id),
      BUILT_IN_VIDEO_THEMES.get(document.id),
    );
  });
});

PRESETS.forEach(({ document }) => {
  test(`Atlas presets: ${document.id} has AA text in every stock scope`, () => {
    const scopes = [undefined, ...Object.keys(stockContracts)];
    scopes.forEach((preset) => {
      const theme = _theme({ themeId: document.id, preset });
      const roles = TextContrast.listTextContrastFromTheme(theme);
      assert.equal(roles.length, 49);
      assert.deepEqual(roles.filter((role) => { return role.level === "fail"; }), [], `${document.id}/${preset ?? "unscoped"}`);
    });
  });

  test(`Atlas presets: ${document.id} fits default content across the stock catalogue`, () => {
    const theme = _snapshot(document.id);
    Object.keys(stockContracts).forEach((preset) => {
      const request = stockRequestSchema.parse({ preset });
      const report = getStockRequestTextFitReport({
        request,
        theme,
        frameCoverage: "sampled",
      });
      assert.equal(report.frameCoverage, "sampled");
      assert.deepEqual(report.issues, [], `${document.id}/${preset}`);
      assert.equal(report.ok, true);
    });
  });
});

APPROVED_OVERRIDES.forEach(({ themeId, preset, patch }) => {
  test(`Atlas presets: ${themeId}/${preset} contains the complete approved override`, () => {
    const override = BUILT_IN_VIDEO_THEMES.get(themeId)?.overrides?.[preset];
    assert.deepEqual(override, patch);
  });
});

APPROVED_PAIRS.forEach(({ themeId, preset }) => {
  test(`Atlas presets: ${themeId}/${preset} fits default content at every frame`, () => {
    const report = getRenderedTextFitReport({
      request: stockRequestSchema.parse({ preset }),
      theme: _snapshot(themeId),
      frameCoverage: "all",
    });
    assert.deepEqual(report.issues, []);
    assert.equal(report.ok, true);
    assert.ok(Object.keys(report.layouts).length > 0);
  });
});

test("Atlas presets: approved treatments resolve only within their preset scope", () => {
  const themeId = "avandar-night";
  const paper = _theme({ themeId: "folio", preset: "source-merge" });
  const night = _theme({ themeId, preset: "data-pipeline" });
  const nightCounter = _theme({ themeId, preset: "metric-counter" });
  assert.equal(paper.semantic.corner.scale, 0.30);
  assert.equal(paper.semantic.color.ground, "#f5f5f1");
  assert.equal(paper.semantic.color.surface, "#fdfdfb");
  assert.equal(paper.semantic.color.elevated, "#e6e8e5");
  assert.equal(paper.components.SourceMerge.outEdgeWidth, 4.5);
  assert.equal(night.semantic.color.ground, "#0c2136");
  assert.equal(night.components.DataPipeline.activeTintAlpha, 0.085);
  assert.equal(nightCounter.semantic.text.graphic.figure.color, "#f0ec7c");
  assert.equal(nightCounter.semantic.color.accent, "#75baff");
  assert.equal(nightCounter.components.Panel.fill, "#0c2136");
  const wordReveal = _theme({ themeId, preset: "word-reveal" });
  const decisionFork = _theme({ themeId, preset: "decision-fork" });
  const unscoped = _theme({ themeId });
  assert.equal(wordReveal.semantic.color.accent, "#f0ec7c");
  assert.equal(decisionFork.semantic.color.accent, "#f0ec7c");
  assert.equal(unscoped.semantic.color.accent, "#75baff");
  assert.equal(unscoped.semantic.color.highlight, "#eac589");
  const soundings = _theme({ themeId: "soundings", preset: "schema-mapping" });
  assert.equal(soundings.components.SchemaMapping.checkSize, 11);
  const copper = _theme({ themeId: "meridian", preset: "metric-counter" });
  assert.equal(copper.semantic.text.graphic.figure.color, "#ffb985");
  assert.equal(copper.components.Panel.strokeWidth, 0);
  assert.equal(copper.components.Panel.stroke, copper.semantic.color.line);
  ["ground", "starterBackground", "starterGround", "productBackdrop"].forEach((role) => {
    assert.equal(night.atomic.swatch[role], "#0c2136");
  });
});

test("Atlas presets: a built-in draft previews the same child that saving creates", () => {
  const base = BUILT_IN_VIDEO_THEMES.get("avandar-night");
  assert.ok(base);
  const draft = { patch: { other: { video: { atomic: { swatch: { ground: "#142536" } } } } }, overrides: {} };
  const target = makeDraftThemeTargetFromLibrary({
    library: BUILT_IN_VIDEO_THEMES,
    themeId: base.id,
    hasDraft: true,
  });
  const saved = ThemeDrafts.makeNewDocumentFromBase({ base, draft, id: "night-copy", label: "Night copy" });
  assert.equal(saved.extends, base.id);
  assert.deepEqual(saved.overrides ?? {}, {});
  ["metric-counter", "word-reveal", "decision-fork", "data-pipeline"].forEach((preset) => {
    const preview = makeResolvedVideoThemeFromLibrary({
      ...target,
      scope: { overrideIds: [preset], patches: [draft.patch] },
    });
    const persisted = makeResolvedVideoThemeFromLibrary({
      library: makeVideoThemeLibraryFromDocuments([saved]),
      themeId: saved.id,
      scope: { overrideIds: [preset] },
    });
    assert.deepEqual(preview.semantic, persisted.semantic);
    assert.deepEqual(preview.components, persisted.components);
    assert.equal(preview.semantic.color.ground, "#142536");
    assert.equal(preview.semantic.color.accent, "#75baff");
    assert.equal(preview.semantic.color.highlight, "#eac589");
    assert.equal(preview.components.DataPipeline.activeTintAlpha, 0.025);
  });
});

test("Atlas presets: Night shows distinct pending, active and completed pipeline stages", () => {
  const drawing = _drawing({ themeId: "avandar-night", preset: "data-pipeline", frame: 75 });
  ["pending", "active", "complete"].forEach((phase) => {
    const stage = drawing.all(`[data-stage-phase="${phase}"]`)[0];
    assert.ok(stage, phase);
    const outline = stage.querySelector('rect[stroke="#75baff"]');
    assert.equal(Boolean(outline), phase !== "pending", phase);
    if (outline) {
      assert.equal(Number(outline.getAttribute("stroke-width")), 2.2);
      assert.equal(Number(outline.getAttribute("stroke-opacity")), 0.45);
      assert.equal(Number(outline.getAttribute("fill-opacity")) > 0, phase === "complete");
    }
    assert.equal(stage.querySelectorAll("[data-stage-check]").length, phase === "complete" ? 1 : 0);
    assert.equal(stage.querySelectorAll("[data-pipeline-active-ring]").length, phase === "active" ? 1 : 0);
  });
});

test("Atlas presets: Charcoal mapping rings and checks appear only at row contact", () => {
  [55, 74, 93, 112].forEach((contact, row) => {
    [contact - 1, contact].forEach((frame) => {
      const drawing = _drawing({ themeId: "soundings", preset: "schema-mapping", frame });
      const y = 242 + row * 68;
      const rings = drawing.all(`circle[cx="480"][cy="${y}"]`);
      const checks = drawing.all(`path[d^="M474.5 ${y} "]`);
      assert.equal(rings.some((ring) => { return drawing.opacity(ring) > 0; }), frame === contact, `ring ${row} f${frame}`);
      assert.equal(checks.some((check) => { return drawing.opacity(check) > 0; }), frame === contact, `check ${row} f${frame}`);
    });
  });
});

test("Atlas presets: unthemed films retain Classic and all five legacy ids resolve", () => {
  const presetIds = PRESETS.map(({ document }) => { return document.id; });
  assert.deepEqual(ATLAS_PRESET_THEME_IDS, presetIds);
  assert.equal(DEFAULT_VIDEO_THEME_SOURCE.themeId, "classic");
  ["classic", "avandar", "starter", "figtree-studio", "inter-studio"].forEach((themeId) => {
    assert.equal(_theme({ themeId }).id, themeId);
  });
  assert.equal(VideoThemeSnapshots.toResolvedTheme({ snapshot: undefined, overrideIds: [] }).id, "classic");
});
