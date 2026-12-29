import { SteadyShape } from "../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import {
  HUB_CONFIRM_FROM,
  HUB_CONFIRM_TO,
  MERGE,
} from "./SourceMerge.constants";
import { useMergeHub } from "./useMergeHub";
import { useMergeLines } from "./useMergeLines";
import type { ReactNode } from "react";

type Props = { frame: number; accent: string };

/** The hub confirmation's envelope: up and back down inside its window. */
function _getConfirmOpacity(frame: number): number {
  if (frame < HUB_CONFIRM_FROM || frame > HUB_CONFIRM_TO) {
    return 0;
  }
  const phase =
    (frame - HUB_CONFIRM_FROM + 1) / (HUB_CONFIRM_TO - HUB_CONFIRM_FROM + 2);
  return phase < 0.5 ? phase * 2 : (1 - phase) * 2;
}

/** The one restrained ring the hub confirms with, for every source count. */
export function MergeConfirmRing({
  frame,
  accent,
}: Readonly<Props>): ReactNode {
  const { sketch } = GraphicThemeHooks.useGraphicTokens();
  const { confirm } = useMergeLines();
  const { ringRadius } = useMergeHub();
  return (
    <g data-merge-confirm="true" opacity={_getConfirmOpacity(frame)}>
      <SteadyShape
        shape={{
          kind: "circle",
          cx: MERGE.x,
          cy: MERGE.y,
          r: ringRadius,
        }}
        profile={sketch.shape}
        fill="none"
        stroke={accent}
        strokeWidth={confirm}
      />
    </g>
  );
}
