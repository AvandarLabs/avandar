import { renderToStaticMarkup } from "react-dom/server";
import { VideoThemeProvider } from "../../videoTheme/VideoThemeProvider/VideoThemeProvider";
import { VideoThemeSnapshots } from "../../videoTheme/VideoThemeSnapshots/VideoThemeSnapshots";
import { stockContracts } from "../registry/stockContracts";
import { StockGraphic } from "../StockGraphic/StockGraphic";
import { createTextFitCollector } from "./createTextFitCollector";
import { TextFitCollectorContext } from "./TextFitCollectorContext";
import type { StockRequest } from "../contracts/StockContract.types";
import type { TextFitReport } from "../contracts/stockTextLayout/stockTextLayout.types";
import type { TextFitCollector } from "./textFit.types";

/** Every tenth frame of the 180 frame loop, plus its last frame. */
export const DEFAULT_TEXT_FIT_FRAMES: readonly number[] = [
  ...Array.from({ length: 18 }, (_, index) => {
    return index * 10;
  }),
  179,
];

type Options = Readonly<{
  request: StockRequest;
  theme: Parameters<typeof VideoThemeSnapshots.toSource>[0]["snapshot"];
  frames?: readonly number[];
  revision?: string | number;
  /** Receives the collector so a caller can read per-frame diagnostics. */
  onCollector?: (collector: TextFitCollector) => void;
}>;

/**
 * Renders a stock graphic to static markup at sampled frames under a
 * collector and returns the measurements as a `TextFitReport`. No Remotion,
 * no browser. A frame that throws is reported as one invalid-input issue.
 */
export function getRenderedTextFitReport({
  request,
  theme,
  frames = DEFAULT_TEXT_FIT_FRAMES,
  revision = "0",
  onCollector,
}: Options): TextFitReport {
  const contract = stockContracts[request.preset];
  const parsed = (contract.textLayout?.structuralSchema ?? contract.inputSchema)
    .safeParse(request.input ?? contract.defaultInput);
  const collector = createTextFitCollector({ item: request.preset });
  onCollector?.(collector);
  if (!parsed.success) {
    return {
      item: request.preset,
      revision,
      ok: false,
      layouts: {},
      issues: parsed.error.issues.map((issue) => {
        return {
          item: request.preset,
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
  const source = VideoThemeSnapshots.toSource({
    snapshot: theme,
    overrideIds: [request.preset],
  });
  frames.forEach((frame) => {
    collector.setFrame(frame);
    renderToStaticMarkup(
      <VideoThemeProvider source={source} element="none">
        <TextFitCollectorContext.Provider value={collector}>
          <StockGraphic
            {...({ ...request, input: parsed.data } as StockRequest)}
            frame={frame}
          />
        </TextFitCollectorContext.Provider>
      </VideoThemeProvider>,
    );
  });
  return collector.toReport(revision);
}
