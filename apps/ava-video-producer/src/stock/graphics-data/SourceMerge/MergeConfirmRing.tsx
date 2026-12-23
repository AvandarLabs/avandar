import { SteadyShape } from "../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import {
  HUB_CONFIRM_FROM,
  HUB_CONFIRM_TO,
  MERGE,
} from "./SourceMerge.constants";
import { useMergeLines } from "./useMergeLines";
import type { ReactNode } from "react";

type Props = Readonly<{ frame: number; accent: string }>;

/** Bare canvas between the hub's rim and its confirmation ring. */
const RING_GAP = 6;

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
export function MergeConfirmRing({ frame, accent }: Props): ReactNode {
  const style = GraphicThemeHooks.useGraphicProps({
    name: "SourceMerge",
    props: {},
  });
  const { sketch } = GraphicThemeHooks.useGraphicTokens();
  const { rim, confirm } = useMergeLines();
  return (
    <g data-merge-confirm="true" opacity={_getConfirmOpacity(frame)}>
      <SteadyShape
        shape={{
          kind: "circle",
          cx: MERGE.x,
          cy: MERGE.y,
          r: style.mergeRadius + rim / 2 + RING_GAP + confirm / 2,
        }}
        profile={sketch.shape}
        fill="none"
        stroke={accent}
        strokeWidth={confirm}
      />
    </g>
  );
}
