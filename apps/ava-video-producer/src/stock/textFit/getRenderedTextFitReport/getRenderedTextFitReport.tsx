import { renderToStaticMarkup } from "react-dom/server";
import { VideoThemeProvider } from "../../../videoTheme/VideoThemeProvider/VideoThemeProvider";
import { VideoThemeSnapshots } from "../../../videoTheme/VideoThemeSnapshots/VideoThemeSnapshots";
import { stockContracts } from "../../registry/stockContracts";
import { StockGraphic } from "../../StockGraphic/StockGraphic";
import { createTextFitCollector } from "../createTextFitCollector/createTextFitCollector";
import { TextFitCollectorContext } from "../useTextFitCollector";
import type { StockRequest } from "../../contracts/StockContract.types";
import type { TextFitReport } from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { TextFitCollector } from "../textFit.types";

/** Every tenth frame of the 180 frame loop, plus its last frame. */
export const DEFAULT_TEXT_FIT_FRAMES: readonly number[] = [
  ...Array.from({ length: 18 }, (_, index) => {
    return index * 10;
  }),
  179,
];

/** Every second frame, for presets whose shapes cross text for a few frames. */
export const DENSE_TEXT_FIT_FRAMES: readonly number[] = [
  ...Array.from({ length: 90 }, (_unused, index) => {
    return index * 2;
  }),
  179,
];

/**
 * Presets where default sampling misses a short overlap. Frames and shapes
 * that move past text need every 2nd frame to be seen reliably.
 */
const DENSE_FRAME_PRESETS: ReadonlySet<string> = new Set([
  "community-coordination-table",
  "aid-cargo-mode-handoff",
]);

type Options = {
  request: StockRequest;
  theme: Parameters<typeof VideoThemeSnapshots.toSource>[0]["snapshot"];
  frames?: readonly number[];
  revision?: string | number;
  /** Receives the collector so a caller can read per-frame diagnostics. */
  onCollector?: (collector: TextFitCollector) => void;
};

type InvalidReportOptions = {
  preset: StockRequest["preset"];
  revision: string | number;
  issues: ReadonlyArray<{ path: PropertyKey[] }>;
};

type RenderFailureOptions = {
  report: TextFitReport;
  preset: StockRequest["preset"];
  failures: readonly string[];
};

type RenderFramesOptions = {
  request: StockRequest;
  input: unknown;
  frames: readonly number[];
  source: ReturnType<typeof VideoThemeSnapshots.toSource>;
  collector: TextFitCollector;
};

function _getInvalidReport({
  preset,
  revision,
  issues,
}: Readonly<InvalidReportOptions>): TextFitReport {
  return {
    item: preset,
    revision,
    ok: false,
    layouts: {},
    issues: issues.map((issue) => {
      return {
        item: preset,
        slotId: issue.path.join(".") || "input",
        fieldPath: issue.path.map(String),
        tokenPath: "text.graphic.data",
        fontId: "",
        instanceId: "",
        reason: "invalid-input",
        availableWidth: 0,
        availableLines: 0,
      };
    }),
  };
}

function _withRenderFailure({
  report,
  preset,
  failures,
}: Readonly<RenderFailureOptions>): TextFitReport {
  if (report.ok && failures.length > 0) {
    return {
      ...report,
      ok: false,
      issues: [
        {
          item: preset,
          slotId: "render",
          fieldPath: [],
          tokenPath: "text.graphic.data",
          fontId: "",
          instanceId: "",
          reason: "invalid-input",
          message: failures[0],
          availableWidth: 0,
          availableLines: 0,
        },
      ],
    };
  }
  return report;
}

function _renderFrames({
  request,
  input,
  frames,
  source,
  collector,
}: Readonly<RenderFramesOptions>): string[] {
  const failures: string[] = [];
  frames.forEach((frame) => {
    collector.setFrame(frame);
    try {
      renderToStaticMarkup(
        <VideoThemeProvider source={source} element="none">
          <TextFitCollectorContext.Provider value={collector}>
            <StockGraphic
              {...({ ...request, input } as StockRequest)}
              frame={frame}
            />
          </TextFitCollectorContext.Provider>
        </VideoThemeProvider>,
      );
    } catch (error) {
      failures.push(error instanceof Error ? error.message : String(error));
    }
  });
  return failures;
}

/**
 * Renders a stock graphic to static markup at sampled frames under a
 * collector and returns the measurements as a `TextFitReport`. No Remotion,
 * no browser. A frame that throws is reported as one invalid-input issue.
 */
export function getRenderedTextFitReport({
  request,
  theme,
  frames = DENSE_FRAME_PRESETS.has(request.preset)
    ? DENSE_TEXT_FIT_FRAMES
    : DEFAULT_TEXT_FIT_FRAMES,
  revision = "0",
  onCollector,
}: Readonly<Options>): TextFitReport {
  const contract = stockContracts[request.preset];
  const parsed = (
    contract.textLayout?.structuralSchema ?? contract.inputSchema
  ).safeParse(request.input ?? contract.defaultInput);
  const collector = createTextFitCollector(request.preset);
  onCollector?.(collector);
  if (!parsed.success) {
    return _getInvalidReport({
      preset: request.preset,
      revision,
      issues: parsed.error.issues,
    });
  }
  const source = VideoThemeSnapshots.toSource({
    snapshot: theme,
    overrideIds: [request.preset],
  });
  const failures = _renderFrames({
    request,
    input: parsed.data,
    frames,
    source,
    collector,
  });
  return _withRenderFailure({
    report: collector.toReport(revision),
    preset: request.preset,
    failures,
  });
}
