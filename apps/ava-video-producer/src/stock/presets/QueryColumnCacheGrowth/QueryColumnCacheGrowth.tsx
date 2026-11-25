import { StockTextSlotsContext } from "../../primitives/StockTextSlotsContext";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { CachedRelation } from "./CachedRelation/CachedRelation";
import { CachePhaseCopyLabels } from "./CachePhaseCopyLabels";
import { CacheRequests } from "./CacheRequests";
import { getCacheSceneFromFrame } from "./getCacheSceneFromFrame";
import { getQueryColumnCacheTextSlots } from "./getQueryColumnCacheTextSlots/getQueryColumnCacheTextSlots";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./QueryColumnCacheGrowth.schema";
import type { ReactNode } from "react";
/** Inputs for QueryColumnCacheGrowth. */
type Props = GraphicProps & { input: Input };
/**
 * Column containment grows one retained relation without changing row grain.
 */
export function QueryColumnCacheGrowth({
  frame,
  input,
  accent,
}: Readonly<Props>): ReactNode {
  const theme = GraphicThemeHooks.useGraphicTheme();
  const motion = GraphicThemeHooks.useGraphicMotion();
  const scene = getCacheSceneFromFrame({ frame, input, motion });
  const slots = getQueryColumnCacheTextSlots({
    input,
    theme,
    canvas: { width: 960, height: 600 },
  });
  return (
    <StockTextSlotsContext.Provider value={slots}>
      <g>
        <CacheRequests
          input={input}
          scene={scene}
          frame={frame}
          accent={accent}
        />
        <CachedRelation
          input={input}
          scene={scene}
          frame={frame}
          accent={accent}
        />
        <CachePhaseCopyLabels copy={input.copy} frame={frame} />
      </g>
    </StockTextSlotsContext.Provider>
  );
}
