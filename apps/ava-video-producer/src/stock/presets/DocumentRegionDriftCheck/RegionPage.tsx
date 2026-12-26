import { Motion } from "../../../motion";
import { getCueProgress } from "../../primitives/CueFadeIn/getCueProgress";
import { useCardLineInk } from "../../primitives/RoomyLabel/useCardLineInk";
import { SteadyRect } from "../../primitives/SteadyShape/SteadyRect";
import { useCappedStroke } from "../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import {
  CURRENT_PAGE_ORIGINS,
  SAVED_PAGE_BOUNDS,
} from "./DocumentPageGeometry.constants";
import { DocumentTextRules } from "./DocumentTextRules/DocumentTextRules";
import { ENTRY_CUE } from "./driftCues.constants";
import { getRegionFromInput } from "./getRegionFromInput";
import type { Input } from "./DocumentRegionDriftCheck.schema";
import type { Side } from "./driftLayout.constants";
import type { ReactNode } from "react";

type Props = { input: Input; frame: number; side: Side };

/** Where a page is on a frame: only the current one comes in. */
function usePageOrigin({
  frame,
  side,
}: Readonly<Pick<Props, "frame" | "side">>): { x: number; y: number } {
  const motion = GraphicThemeHooks.useGraphicMotion();
  if (side === "saved") {
    return SAVED_PAGE_BOUNDS;
  }
  const t = getCueProgress({
    ...{ frame, ...ENTRY_CUE },
    frames: motion.scale(ENTRY_CUE.last - ENTRY_CUE.cue),
    easing: motion.travel.easing,
  });
  const { entering, settled } = CURRENT_PAGE_ORIGINS;
  return {
    x: Motion.mix({ t, from: entering.x, to: settled.x }),
    y: Motion.mix({ t, from: entering.y, to: settled.y }),
  };
}

/**
 * A page with the saved region at its exact place. The region looks the same
 * on both pages and on every frame, for it says nothing of the content.
 */
export function RegionPage({ input, frame, side }: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const ink = useCardLineInk("surface");
  const strokeWidth = useCappedStroke("hairline");
  const regionStroke = useCappedStroke("default");
  const { x, y } = usePageOrigin({ frame, side });
  const region = getRegionFromInput(input);
  return (
    <g>
      <SteadyRect
        data-page-outline={side}
        {...{ x, y, strokeWidth }}
        width={SAVED_PAGE_BOUNDS.width}
        height={SAVED_PAGE_BOUNDS.height}
        fill={tokens.color.surface}
        stroke={tokens.color.line}
      />
      <DocumentTextRules {...{ tokens, x, y }} />
      <SteadyRect
        data-saved-region={side}
        data-page={input.saved.page}
        x={x + region.x}
        y={y + region.y}
        width={region.width}
        height={region.height}
        fill={ink}
        fillOpacity={scales.wash(tokens.alpha.wash)}
        stroke={ink}
        strokeWidth={regionStroke}
      />
    </g>
  );
}
