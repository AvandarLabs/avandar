import { Motion } from "../../../../motion";
import { StockRect } from "../../../primitives/StockRect";
import { TradeoffLeafLabel, type TradeoffLeafPose } from "../TradeoffLeafLabel";
import { TradeoffPoints } from "../TradeoffPoints";
import { TradeoffLeafOutline } from "./TradeoffLeafOutline";
import { useTradeoffLeafPresentation } from "./useTradeoffLeafPresentation";
import type { Input } from "../TradeoffPivot.schema.ts";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  side: "gain" | "concession";
  frame: number;
  accent: string;
};

function _getLeafPose({
  panel,
  entrance,
  angle,
}: ReturnType<typeof useTradeoffLeafPresentation>): TradeoffLeafPose {
  return {
    angle,
    scaleX: Motion.mix({ t: entrance, from: 0.06, to: 1 }),
    container: {
      left: panel.x,
      top: panel.y,
      width: panel.width,
      height: panel.height,
      radius: panel.rx,
      stroke: 0.5,
    },
  };
}
/**
 * Equal leaves unfold in authored order. The angle carries no numeric meaning.
 */
export function TradeoffLeaf(props: Readonly<Props>): ReactNode {
  const presentation = useTradeoffLeafPresentation(props);
  const pose = _getLeafPose(presentation);

  return (
    <g
      data-leaf={props.side}
      opacity={presentation.entrance}
      transform={`translate(480 170) rotate(${pose.angle}) scale(${pose.scaleX} 1) translate(-480 -170)`}
    >
      <StockRect
        {...presentation.panel}
        fill={presentation.tokens.color.surface}
        stroke={presentation.tokens.color.line}
      />
      <TradeoffLeafOutline {...presentation} />
      <g aria-label={presentation.label.text}>
        <TradeoffLeafLabel
          {...presentation.label}
          pose={pose}
          fieldPath={["sideLabels", props.side]}
          anchor="middle"
          color={presentation.color}
        />
      </g>
      <TradeoffPoints
        pose={pose}
        field={presentation.isGain ? "gains" : "concessions"}
        points={
          presentation.isGain ? props.input.gains : props.input.concessions
        }
        x={presentation.x}
        color={presentation.color}
      />
    </g>
  );
}
