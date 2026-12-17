import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { registerStockPresetAssertions } from "../../../../../../tests/helpers/registerStockPresetAssertions";
import { getStockRequestTextFitReport } from "../../../../../showcase/textFit/getStockRequestTextFitReport";
import { getTextBoundsFromRun } from "../../../../../textMetrics/getTextBoundsFromRun";
import { BUILT_IN_VIDEO_THEMES } from "../../../../../videoTheme/makeVideoThemeLibraryFromDocuments/makeVideoThemeLibraryFromDocuments";
import { VideoThemeProvider } from "../../../../../videoTheme/VideoThemeProvider/VideoThemeProvider";
import { VideoThemeSnapshots } from "../../../../../videoTheme/VideoThemeSnapshots/VideoThemeSnapshots";
import { getChartSource } from "../../../../__tests__/chartSlots.fixtures";
import { StockGraphic } from "../../../../StockGraphic/StockGraphic";
import { getRenderedTextFitReport } from "../../../../textFit/getRenderedTextFitReport/getRenderedTextFitReport";
import { provenancePeelbackContract as contract } from "../../ProvenancePeelback.contract";
import {
  DEFAULT_INPUT,
  fixtures,
  invalidInputs,
} from "../../ProvenancePeelback.fixtures";
import { inputSchema } from "../../ProvenancePeelback.schema";
import { assertBothArrangementsKeepActualSourceArrangement as _assertBothArrangementsKeepActualSourceArrangement } from "./assertBothArrangementsKeepActualSourceArrangement";
import { assertFocalCitationNamesOnlyInput as _assertFocalCitationNamesOnlyInput } from "./assertFocalCitationNamesOnlyInput";
import { ProvenancePeelbackTestState } from "./ProvenancePeelbackTestState";
import type { VideoThemeSource } from "../../../../../videoTheme/videoTheme.types";
import type { StockRequest } from "../../../../contracts/StockContract.types";

const { render: _render, visibleTexts: _visibleTexts } =
  ProvenancePeelbackTestState;

registerStockPresetAssertions({
  contract,
  inputSchema,
  defaultInput: DEFAULT_INPUT,
  fixtures,
  invalidInputs,
  render: _render,
  excludedTextFields: ["id", "selectedSourceId", "sourceArrangement"],
  getVisibleTexts: ({ input }) => {
    return _visibleTexts(input);
  },
});

test("the focal citation names only the selected source's exact passage and optional locator", () => {
  fixtures.forEach(({ input }) => {
    return _assertFocalCitationNamesOnlyInput(input);
  });
});

test("both arrangements keep actual paragraph baselines within their upright source sheets", () => {
  ["fan", "parallel-sheets"].forEach((sourceArrangement) => {
    return _assertBothArrangementsKeepActualSourceArrangement(
      sourceArrangement,
    );
  });
});

test("provenance preflight checks the source's furthest translated pose", () => {
  const preset = "provenance-peelback";
  const input = DEFAULT_INPUT;
  const request = {
    preset,
    input: {
      ...input,
      sources: [
        { ...input.sources[0], excerpt: "W".repeat(14) },
        ...input.sources.slice(1),
      ],
    },
  } satisfies StockRequest;
  const theme = _getFigtreeSnapshot({
    motion: {
      tempo: 1,
      easingProfile: "authored",
      travel: { easing: [1 / 3, 2, 2 / 3, 2] },
    },
    text: { graphic: { data: { letterSpacing: 0.046 } } },
  });
  const source = VideoThemeSnapshots.toSource({
    snapshot: theme,
    overrideIds: [],
  });
  assert.doesNotThrow(() => {
    return _drawStock({ request, source, frame: 70 });
  });
  assert.throws(() => {
    return _drawStock({ request, source, frame: 77 });
  }, /sources\.0\.excerpt: word-overflow/u);
  _assertPublishedIssue({
    request,
    theme,
    slotId: "sources.0.excerpt",
    reason: "word-overflow",
  });
});

test("provenance text clears the actual rounded edge of the fanned sheet", () => {
  const request = { preset: "provenance-peelback" } as const;
  const theme = _getFigtreeSnapshot({ corner: { scale: 3 } });
  const source = VideoThemeSnapshots.toSource({
    snapshot: theme,
    overrideIds: [],
  });
  const report = getStockRequestTextFitReport({ request, theme });
  assert.equal(report.ok, true, JSON.stringify(report.issues));
  assert.match(
    _drawStock({ request, source, frame: 150 }),
    /Sample review notes/u,
  );
});

test("provenance rejects an excerpt that crosses the rotated sheet edge", () => {
  const preset = "provenance-peelback";
  const input = DEFAULT_INPUT;
  const sources = [
    input.sources[0],
    { ...input.sources[1], excerpt: "W".repeat(78) },
  ];
  const theme = _getFigtreeSnapshot({
    text: { graphic: { data: { lineHeight: 4.8 } } },
  });
  const source = VideoThemeSnapshots.toSource({
    snapshot: theme,
    overrideIds: [],
  });
  const square = {
    preset,
    input: { ...input, sources, sourceArrangement: "parallel-sheets" },
  } as const;
  const fan = {
    preset,
    input: { ...input, sources, sourceArrangement: "fan" },
  } as const;
  assert.equal(
    getStockRequestTextFitReport({ request: square, theme }).ok,
    true,
  );
  assert.match(
    _drawStock({ request: square, source, frame: 150 }),
    /sources\.1\.excerpt/u,
  );
  _assertPublishedIssue({
    request: fan,
    theme,
    slotId: "sources.1.excerpt",
    reason: "height-overflow",
  });
  assert.throws(() => {
    return _drawStock({ request: fan, source, frame: 150 });
  }, /sources\.1\.excerpt.*height-overflow/u);
});

test("provenance underline follows the measured first line across faces", () => {
  const preset = "provenance-peelback";
  const input = DEFAULT_INPUT;
  const request = {
    preset,
    input: {
      ...input,
      sources: [
        {
          ...input.sources[0],
          excerpt:
            "Wells in the downstream register are measured against field notes.",
        },
        ...input.sources.slice(1),
      ],
    },
  } satisfies StockRequest;
  const figtree = _readMeasuredUnderline({
    request,
    outerSource: getChartSource("figtreeStudio"),
  });
  const mono = _readMeasuredUnderline({
    request,
    outerSource: getChartSource("jetbrainsMono"),
  });
  assert.notEqual(mono, figtree);
  const minimum = fixtures.find(({ id }) => {
    return id === "minimum";
  })!.input;
  const empty = _drawStock({
    request: { preset, input: minimum },
    source: getChartSource(),
    frame: 150,
  });
  assert.equal(_readUnderlineEnd(empty), 16);
});

function _readMeasuredUnderline({
  request,
  outerSource,
}: Readonly<{
  request: StockRequest;
  outerSource: ReturnType<typeof getChartSource>;
}>): number {
  const report = getRenderedTextFitReport({ request, outerSource });
  const fitted = report.layouts["sources.0.excerpt"];
  assert.equal(fitted?.profile, "generic", JSON.stringify(report.issues));
  assert.ok(fitted.layout.lines.length > 1);
  const edge = getTextBoundsFromRun({
    run: fitted.layout.lines[0].run,
    anchor: "start",
    baseline: 92,
  }).xMax;
  const end = _readUnderlineEnd(
    _drawStock({ request, source: outerSource, frame: 150 }),
  );
  assert.equal(end, 16 + edge);
  return end;
}

function _readUnderlineEnd(markup: string): number {
  const underline = markup.match(
    /<line\b[^>]*data-citation-underline="[^"]*"[^>]*>/u,
  )?.[0];
  assert.ok(underline);
  assert.match(underline, /\bx1="16"/u);
  assert.match(underline, /\by1="96"/u);
  return Number(underline.match(/\bx2="([^"]*)"/u)?.[1]);
}

function _getFigtreeSnapshot(semantic: Readonly<Record<string, unknown>>) {
  return VideoThemeSnapshots.fromLibrary({
    library: BUILT_IN_VIDEO_THEMES,
    themeId: "figtree-studio",
    patches: [{ other: { video: { semantic } } }],
  });
}

function _assertPublishedIssue({
  request,
  theme,
  slotId,
  reason,
}: Readonly<{
  request: StockRequest;
  theme: ReturnType<typeof _getFigtreeSnapshot>;
  slotId: string;
  reason: string;
}>): void {
  const report = getStockRequestTextFitReport({ request, theme });
  assert.ok(
    report.issues.some((issue) => {
      return issue.slotId === slotId && issue.reason === reason;
    }),
    JSON.stringify(report.issues),
  );
}

function _drawStock({
  request,
  source,
  frame,
}: Readonly<{
  request: StockRequest;
  source: VideoThemeSource;
  frame: number;
}>): string {
  return renderToStaticMarkup(
    createElement(VideoThemeProvider, {
      source,
      element: "none",
      children: createElement(StockGraphic, { ...request, frame }),
    }),
  );
}
