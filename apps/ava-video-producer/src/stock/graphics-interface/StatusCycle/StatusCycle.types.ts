import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { StatusCycleInput } from "../../presets/StatusCycle/StatusCycle.schema";
import type { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";

/** Rendering data shared within StatusCycle. */
export type Props = GraphicProps & { input: StatusCycleInput };

/**
 * Frame state returned by getStatusProgressFromFrame and carried by Drawing
 * so the StatusCycle panel and timeline stay in sync.
 */
export type StatusFrameState = {
  activeIndex: number;
  isBusy: boolean;
  isTerminal: boolean;
  isSuccess: boolean;
  percent: number;
};

/** Rendering data shared within StatusCycle. */
export type Drawing = Props &
  StatusFrameState & {
    atomic: ReturnType<typeof GraphicThemeHooks.useGraphicTheme>["atomic"];
    color: ReturnType<typeof GraphicThemeHooks.useGraphicTokens>["color"];
    stroke: ReturnType<typeof GraphicThemeHooks.useGraphicTokens>["stroke"];
    sketch: ReturnType<typeof GraphicThemeHooks.useGraphicTokens>["sketch"];
    shapes: ReturnType<typeof GraphicThemeHooks.useGraphicShapeScales>;
    motion: ReturnType<typeof GraphicThemeHooks.useGraphicMotion>;
  };
