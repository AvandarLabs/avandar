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
  StockTextLayoutResult,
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
  /** Receives the collector so a caller can read per-frame diagnostics. */
  onCollector?: (collector: TextFitCollector) => void;
};

type InvalidReportOptions = {
  preset: StockRequest["preset"];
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
  issues,
}: Readonly<InvalidReportOptions>): TextFitReport {
  return {
    item: preset,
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
 * Keys a slot for the per-check measurement memo by its JSON. NaN, Infinity
 * and -0, which JSON writes as null or 0, stay distinct, so two slots share
 * a key only when every value the measurement reads is equal.
 */
function _buildSlotKey(slot: TextSlot): string {
  return JSON.stringify(slot, (_key, value: unknown) => {
    const isUnstableNumber =
      typeof value === "number" &&
      (!Number.isFinite(value) || Object.is(value, -0));
    return isUnstableNumber
      ? { number: Object.is(value, -0) ? "-0" : String(value) }
      : value;
  });
}

/**
 * Measures a stock graphic by rendering its selected frames to static markup.
 * Each distinct slot is measured once per call, however many frames draw it,
 * and its later reports return that same result. A drawing exception adds an
 * invalid-input issue if collection found no fit issues.
 */
export function getRenderedTextFitReport(
  options: Readonly<Options>,
): TextFitReport {
  const { request, onSlot, onCollector } = options;
  const contract = stockContracts[request.preset];
  const parsed = contract.inputSchema.safeParse(
    request.input === undefined ? contract.defaultInput : request.input,
  );
  // Frames repeat most slots, and equal keys mean equal measurement input.
  const measuredSlots = new Map<string, StockTextLayoutResult>();
  const collector = createTextFitCollector(request.preset, (slot) => {
    onSlot?.(slot);
    const key = _buildSlotKey(slot);
    const measured = measuredSlots.get(key) ?? getTextFitInsideOwnBounds(slot);
    measuredSlots.set(key, measured);
    return measured;
  });
  onCollector?.(collector);
  if (!parsed.success) {
    return _getInvalidReport({
      preset: request.preset,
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
    report: collector.toReport(),
    preset: request.preset,
    failures,
  });
}
