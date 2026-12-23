import { LabelSlots } from "../../primitives/LabelSlots/LabelSlots";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { CachedRelation } from "./CachedRelation/CachedRelation";
import { CacheRequestRoutes } from "./CacheRequestRoutes/CacheRequestRoutes";
import { CacheRequests } from "./CacheRequests";
import { getCacheSceneFromFrame } from "./getCacheSceneFromFrame";
import { MissingCacheColumns } from "./MissingCacheColumns";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./QueryColumnCacheGrowth.schema";
import type { ReactNode } from "react";

/** Inputs for QueryColumnCacheGrowth. */
type Props = GraphicProps & { input: Input };

/**
 * A cached table answers one request, then grows by only the columns a second
 * request is missing. Its rows and the columns it already had stay put.
 */
export function QueryColumnCacheGrowth({
  frame,
  input,
  accent,
  id,
}: Readonly<Props>): ReactNode {
  const motion = GraphicThemeHooks.useGraphicMotion();
  const scene = getCacheSceneFromFrame({ frame, input, motion });
  const phase = scene.isCommitted ? "after" : "before";
  return (
    <g data-cache-phase={phase}>
      <CacheRequests input={input} scene={scene} accent={accent} />
      <CachedRelation input={input} scene={scene} accent={accent} />
      <CacheRequestRoutes id={id} input={input} scene={scene} accent={accent} />
      {scene.isMissingShown ? (
        <MissingCacheColumns input={input} scene={scene} />
      ) : undefined}
      <LabelSlots
        fits={[
          { slotId: "copy.context", fieldPath: ["copy", "context"] },
          { slotId: `copy.${phase}`, fieldPath: ["copy", phase] },
        ]}
        labels={[
          [input.copy.context, 60, 580, 840, 14, 1],
          [input.copy[phase], 250, 30, 650, 14, 2],
        ]}
      />
    </g>
  );
}
