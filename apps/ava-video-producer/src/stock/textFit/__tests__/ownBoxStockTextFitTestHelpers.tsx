import assert from "node:assert/strict";
import { prop } from "@avandar/utils";
import { renderToStaticMarkup } from "react-dom/server";
import classicTheme from "../../../../themes/classic.theme.json";
import { getStockRequestTextFitReport } from "../../../showcase/textFit/getStockRequestTextFitReport";
import { BUILT_IN_VIDEO_THEMES } from "../../../videoTheme/makeVideoThemeLibraryFromDocuments/makeVideoThemeLibraryFromDocuments";
import { VideoThemeProvider } from "../../../videoTheme/VideoThemeProvider/VideoThemeProvider";
import { getScopedVideoThemeSource } from "../../../videoTheme/VideoThemeScope/getScopedVideoThemeSource/getScopedVideoThemeSource";
import { VideoThemeSnapshots } from "../../../videoTheme/VideoThemeSnapshots/VideoThemeSnapshots";
import { stockContracts } from "../../registry/stockContracts";
import { StockGraphic } from "../../StockGraphic/StockGraphic";
import { getRenderedTextFitReport } from "../getRenderedTextFitReport/getRenderedTextFitReport";
import type {
  VideoThemePatch,
  VideoThemeSource,
} from "../../../videoTheme/videoTheme.types";
import type {
  StockPresetId,
  StockRequest,
} from "../../contracts/StockContract.types";

/** Applies a theme patch to a stock fit test source. */
export function getSourceWithThemePatch(
  themeId: string,
  patch: VideoThemePatch,
): VideoThemeSource {
  const snapshot = VideoThemeSnapshots.fromLibrary({
    library: BUILT_IN_VIDEO_THEMES,
    themeId,
  });
  return getScopedVideoThemeSource({
    outer: VideoThemeSnapshots.toSource({ snapshot, overrideIds: [] }),
    inner: { patches: [patch] },
  });
}

/**
 * Returns a built-in theme's source with one preset's overrides applied, for
 * example to draw that preset with `drawStock`.
 */
export function getPresetSourceFromThemeId({
  themeId,
  presetId,
}: Readonly<{ themeId: string; presetId: StockPresetId }>): VideoThemeSource {
  const snapshot = VideoThemeSnapshots.fromLibrary({
    library: BUILT_IN_VIDEO_THEMES,
    themeId,
  });
  return VideoThemeSnapshots.toSource({ snapshot, overrideIds: [presetId] });
}

/** The distinct slots and input fields a fit report refuses, each sorted. */
type RefusedFields = { slotIds: string[]; fieldPaths: string[] };

/**
 * Returns what the published fit check refuses for a request under a
 * built-in theme, for example to assert that a refusal names its field. Both
 * lists are empty when the request fits.
 */
export function getRefusedFieldsFromRequest({
  request,
  themeId,
}: Readonly<{ request: StockRequest; themeId: string }>): RefusedFields {
  const { issues } = getStockRequestTextFitReport({
    request,
    theme: VideoThemeSnapshots.fromLibrary({
      library: BUILT_IN_VIDEO_THEMES,
      themeId,
    }),
    overrideIds: [request.preset],
  });
  const fieldPaths = issues.map(({ fieldPath }) => {
    return fieldPath.join(".");
  });
  return {
    slotIds: [...new Set(issues.map(prop("slotId")))].sort(),
    fieldPaths: [...new Set(fieldPaths)].sort(),
  };
}

/** Renders a stock fit witness at its authored frame. */
export function drawStock(
  request: StockRequest,
  source: ReturnType<typeof getScopedVideoThemeSource>,
  frame: number,
): string {
  return renderToStaticMarkup(
    <VideoThemeProvider source={source} element="none">
      <StockGraphic {...request} frame={frame} />
    </VideoThemeProvider>,
  );
}

/** Checks a canvas height overflow in preflight and direct drawing. */
export function assertCanvasOverflow(
  request: StockRequest,
  field: string,
  patch: VideoThemePatch,
): void {
  const frame = 150;
  const outerSource = getSourceWithThemePatch("figtree-studio", patch);
  const report = getRenderedTextFitReport({
    request,
    outerSource,
    frames: [frame],
  });
  assert.equal(report.ok, false);
  assert.ok(
    report.issues.some(({ slotId, fieldPath, reason }) => {
      return (
        slotId === field &&
        fieldPath.join(".") === field &&
        reason === "height-overflow"
      );
    }),
    JSON.stringify(report.issues),
  );
  assert.throws(
    () => {
      return drawStock(request, outerSource, frame);
    },
    (error) => {
      return (
        error instanceof Error &&
        error.message.includes(`/${field}: height-overflow`)
      );
    },
  );
}

/** Creates a theme patch for graphic text roles. */
export function createGraphicTextPatch(
  graphic: Readonly<Record<string, unknown>>,
): VideoThemePatch {
  return { other: { video: { semantic: { text: { graphic } } } } };
}

/** Enlarges the stock type scale for large-type fit stress. */
export function createLargeTypePatch(): VideoThemePatch {
  const fontSizes = Object.fromEntries(
    Object.entries(classicTheme.fontSizes).map(([step, size]) => {
      return [step, `${Math.round(Number.parseFloat(size) * 1.5)}px`];
    }),
  );
  return { fontSizes };
}

/** Returns the typography overrides used to stress Classic admission. */
export function getClassicStressPatches(): Array<[string, VideoThemePatch]> {
  const graphic = Object.fromEntries(
    Object.keys(classicTheme.other.video.semantic.text.graphic).map((role) => {
      return [role, { lineHeight: 3 }];
    }),
  );
  return [
    ["tall lines", createGraphicTextPatch(graphic)],
    ["large type", createLargeTypePatch()],
  ];
}

/** Builds inputs that exceed authored Classic width gates. */
export function getClassicWidthChecks(): ReadonlyArray<{
  request: StockRequest;
  slotId: string;
}> {
  const metric = stockContracts["metric-counter"].defaultInput;
  const network = stockContracts["network-graph"].defaultInput;
  const nodes = network.nodes.map((node, index) => {
    return index === 0 ? { ...node, label: "W".repeat(9) } : node;
  });
  return [
    {
      request: { preset: "network-graph", input: { ...network, nodes } },
      slotId: "nodes.0.label",
    },
    {
      request: {
        preset: "metric-counter",
        input: { ...metric, label: "W".repeat(33) },
      },
      slotId: "label",
    },
    {
      request: {
        preset: "metric-counter",
        input: { ...metric, value: 999999, unit: "WWW" },
      },
      slotId: "value",
    },
  ];
}

/** Builds a single-bar request for animation bounds tests. */
export function createOneBarRequest(): StockRequest {
  const input = stockContracts["bar-race"].defaultInput;
  return {
    preset: "bar-race",
    input: {
      ...input,
      bars: [{ ...input.bars[0], start: 100, end: 100, from: 0, to: 0 }],
      showLegend: false,
    },
  };
}

/** Checks that published stock preflight reports a slot issue. */
export function assertPublishedIssue(
  request: StockRequest,
  theme: ReturnType<typeof VideoThemeSnapshots.fromLibrary>,
  slotId: string,
  reason: string,
): void {
  const report = getStockRequestTextFitReport({ request, theme });
  assert.ok(
    report.issues.some((issue) => {
      return issue.slotId === slotId && issue.reason === reason;
    }),
    JSON.stringify(report.issues),
  );
}

/** Looks up a curated-theme rejection in the shared own-box matrix. */
export function isOwnBoxFixtureRejected(
  rejected: readonly string[],
  themeId: string,
  id: string,
): boolean {
  return (
    themeId !== "classic" &&
    (rejected.includes(id) || rejected.includes(`${themeId}:${id}`))
  );
}
