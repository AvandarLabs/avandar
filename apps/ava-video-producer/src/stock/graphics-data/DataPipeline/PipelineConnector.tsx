import { SteadyShape } from "../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { CONNECTOR_Y } from "./DataPipeline.constants";
import { useConnectorSpan } from "./useConnectorSpan";
import { usePipelineEntrance } from "./usePipelineEntrance";
import type { ReactNode } from "react";

type Props = Readonly<{ frame: number; stageIndex: number; stageX: number }>;

/** The heaviest line that still reads as one behind a marker. */
const HEAVIEST_LINE = 5;

/** The line between two stage cards, which appears with the second one. */
export function PipelineConnector({
  frame,
  stageIndex,
  stageX,
}: Props): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const shapes = GraphicThemeHooks.useGraphicShapeScales();
  const { left, right } = useConnectorSpan(stageX);
  const { opacity } = usePipelineEntrance({ frame, index: stageIndex + 1 });
  return (
    <g opacity={opacity} data-pipeline-connector={stageIndex}>
      <SteadyShape
        shape={{ kind: "path", d: `M${left} ${CONNECTOR_Y} H${right}` }}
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
