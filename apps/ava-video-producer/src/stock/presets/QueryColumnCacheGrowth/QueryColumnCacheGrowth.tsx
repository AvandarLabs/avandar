import { LabelSlots } from "../../primitives/LabelSlots/LabelSlots";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { CachedRelation } from "./CachedRelation/CachedRelation";
import { CacheRequests } from "./CacheRequests";
import { getCacheSceneFromFrame } from "./getCacheSceneFromFrame";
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
  const motion = GraphicThemeHooks.useGraphicMotion();
  const scene = getCacheSceneFromFrame({ frame, input, motion });
  const phaseField = frame >= 140 ? "after" : "before";
  return (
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
      <LabelSlots
        fits={[
          { slotId: "copy.context", fieldPath: ["copy", "context"] },
          { slotId: `copy.${phaseField}`, fieldPath: ["copy", phaseField] },
        ]}
        labels={[
          [input.copy.context, 60, 580, 840, 14, 1],
          [input.copy[phaseField], 250, 30, 650, 14, 2],
        ]}
      />
    </g>
  );
}
