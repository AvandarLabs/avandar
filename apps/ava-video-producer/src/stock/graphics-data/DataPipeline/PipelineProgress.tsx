import { StockRect } from "../../primitives/StockRect";
import { TRACK_Y } from "./DataPipeline.constants";
import type { Drawing } from "./DataPipeline.types";
import type { ReactNode } from "react";

type Props = Drawing;

/**
 * The rail under the cards of `DataPipeline`. It fills by one stage's share on
 * the frame that stage's check appears.
 */
export function PipelineProgress(props: Readonly<Props>): ReactNode {
  if (!props.input.showProgress) {
    return null;
  }
  const { rail } = props.layout;
  const { completedCount, stages } = props.state;
  const width = rail.right - rail.left;
  const bar = {
    x: rail.left,
    y: TRACK_Y,
    height: props.style.trackHeight,
    rx: props.shapes.corner(props.style.trackHeight / 2),
  };
  return (
    <g
      opacity={props.frameOpacity}
      data-pipeline-meter={`${completedCount}/${stages.length}`}
    >
      <StockRect {...bar} width={width} fill={props.tokens.color.line} />
      {completedCount > 0 ? (
        <StockRect
          {...bar}
          width={(width * completedCount) / stages.length}
          fill={props.accent}
        />
      ) : null}
    </g>
  );
}
