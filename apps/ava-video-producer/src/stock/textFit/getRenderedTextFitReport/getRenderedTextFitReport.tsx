import { renderToStaticMarkup } from "react-dom/server";
import { VideoThemeProvider } from "../../../videoTheme/VideoThemeProvider/VideoThemeProvider";
import { VideoThemeSnapshots } from "../../../videoTheme/VideoThemeSnapshots/VideoThemeSnapshots";
import { stockContracts } from "../../registry/stockContracts";
import { StockGraphic } from "../../StockGraphic/StockGraphic";
import { createTextFitCollector } from "../createTextFitCollector/createTextFitCollector";
import { getTextFitInsideOwnBounds } from "../getTextFitInsideOwnBounds";
import { TextFitCollectorContext } from "../useTextFitCollector";
import type { VideoThemeSource } from "../../../videoTheme/videoTheme.types";
import type { StockRequest } from "../../contracts/StockContract.types";
import type {
  TextFitReport,
  TextSlot,
} from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { TextFitCollector } from "../textFit.types";

/** Every tenth frame of the 180 frame loop, plus its last frame. */
export const DEFAULT_TEXT_FIT_FRAMES: readonly number[] = [
  ...Array.from({ length: 18 }, (_, index) => {
    return index * 10;
  }),
  179,
];

/**
 * Which frames a rendered text fit check renders. `sampled` is every tenth
 * frame and the last one, for interactive editing. `all` is every frame of
 * the loop, for validation and export.
 */
export type TextFitFrameCoverage = "sampled" | "all";

/** Sampled uses the fixed 180-frame schedule. All uses the loop length. */
export function getTextFitFramesFromCoverage(
  options: Readonly<{
    frameCoverage: TextFitFrameCoverage;
    loopFrames: number;
  }>,
): readonly number[] {
  const { frameCoverage, loopFrames } = options;
  if (frameCoverage === "sampled") {
    return DEFAULT_TEXT_FIT_FRAMES;
  }
  return Array.from({ length: loopFrames }, (_, frame) => {
    return frame;
  });
}

type Options = {
  request: StockRequest;
  outerSource?: VideoThemeSource;
  onSlot?: (slot: TextSlot) => void;
  theme?: Parameters<typeof VideoThemeSnapshots.toSource>[0]["snapshot"];
  frames?: readonly number[];
  /** Defaults to sampled. An explicit frames list wins. */
  frameCoverage?: TextFitFrameCoverage;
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

function _getRenderSource({
  request,
  outerSource,
  theme,
}: Readonly<Options>): VideoThemeSource {
  return (
    outerSource ??
    VideoThemeSnapshots.toSource({
      snapshot: theme,
      overrideIds: [request.preset],
    })
  );
}

/**
 * Measures a stock graphic by rendering its selected frames to static markup.
 * A drawing exception adds an invalid-input issue if collection found no
 * fit issues.
 */
export function getRenderedTextFitReport(
  options: Readonly<Options>,
): TextFitReport {
  const { request, revision = "0", onSlot, onCollector } = options;
  const contract = stockContracts[request.preset];
  const parsed = (
    contract.textLayout?.structuralSchema ?? contract.inputSchema
  ).safeParse(
    request.input === undefined ? contract.defaultInput : request.input,
  );
  const collector = createTextFitCollector(
    request.preset,
    "renderTextFit" in contract && contract.renderTextFit
      ? (slot) => {
          onSlot?.(slot);
          return getTextFitInsideOwnBounds(slot);
        }
      : undefined,
  );
  onCollector?.(collector);
  if (!parsed.success) {
    return _getInvalidReport({
      preset: request.preset,
      revision,
      issues: parsed.error.issues,
    });
  }
  const failures = _renderFrames({
    request,
    input: parsed.data,
    frames:
      options.frames ??
      getTextFitFramesFromCoverage({
        frameCoverage: options.frameCoverage ?? "sampled",
        loopFrames: contract.loopFrames,
      }),
    source: _getRenderSource(options),
    collector,
  });
  return _withRenderFailure({
    report: collector.toReport(revision),
    preset: request.preset,
    failures,
  });
}
