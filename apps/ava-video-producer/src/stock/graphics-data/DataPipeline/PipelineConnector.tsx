import { SteadyShape } from "../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { CONNECTOR_Y } from "./DataPipeline.constants";
import { useConnectorSpan } from "./useConnectorSpan";
import { usePipelineEntrance } from "./usePipelineEntrance";
import type { ReactNode } from "react";

type Props = { frame: number; stageIndex: number; stageX: number };

/** The heaviest line that still reads as one behind a marker. */
const HEAVIEST_LINE = 5;
/** How far `SteadyShape` lets a hand-drawn line stray past its ends. */
const HAND_DRAWN_STRAY = 1.5;

/** The line between two stage cards, which appears with the second one. */
export function PipelineConnector({
  frame,
  stageIndex,
  stageX,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const shapes = GraphicThemeHooks.useGraphicShapeScales();
  const { left, right } = useConnectorSpan(stageX);
  const stray = tokens.sketch.shape.roughness > 0 ? HAND_DRAWN_STRAY : 0;
  const { opacity } = usePipelineEntrance({ frame, index: stageIndex + 1 });
  return (
    <g opacity={opacity} data-pipeline-connector={stageIndex}>
      <SteadyShape
        shape={{
          kind: "path",
          d: `M${left + stray} ${CONNECTOR_Y} H${right - stray}`,
        }}
        profile={tokens.sketch.shape}
        stroke={tokens.color.line}
        strokeWidth={Math.min(
          HEAVIEST_LINE,
          shapes.stroke(tokens.stroke.default),
        )}
      />
    </g>
  );
}
