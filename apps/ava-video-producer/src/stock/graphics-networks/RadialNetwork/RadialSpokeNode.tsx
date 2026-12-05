import { Motion } from "../../../motion";
import { Arrive } from "../../graphics-common/Arrive/Arrive";
import { getCircleNodeLabelPositions } from "../../graphics-common/CircleNode/getCircleNodeLabelPositions";
import { NodeRings } from "../../graphics-common/CircleNode/NodeRings";
import {
  GRAPHIC_HEIGHT,
  GRAPHIC_WIDTH,
} from "../../graphics-common/graphicCanvas.constants";
import { Text } from "../../graphics-common/Text";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { TextFitHint } from "../../textFit/textFit.types";
import type { ReactNode } from "react";

type Props = {
  x: number;
  y: number;
  label: string;
  frame: number;
  index: number;
  accent: string;
  active: number;
};

function _getRise(
  frame: number,
  index: number,
  motion: ReturnType<typeof GraphicThemeHooks.useGraphicMotion>,
): number {
  if (motion.entranceStyle !== "rise") {
    return 0;
  }
  const progress = Motion.ramp({
    frame,
    at: 12 + index * motion.stagger.list,
    dur: motion.entrance.duration,
    easing: motion.entrance.easing,
  });
  return Motion.mix({ t: progress, from: motion.entrance.distance, to: 0 });
}

function _getSpokeLabelFit(index: number, rise: number): TextFitHint {
  return {
    slotId: `spokes.${index}`,
    fieldPath: ["spokes", index],
    width: 140,
    classicReference: { fontId: "arial", fontSize: 18, width: 140 },
    bounds: {
      x: 0,
      y: -rise,
      width: GRAPHIC_WIDTH,
      height: GRAPHIC_HEIGHT,
    },
  };
}

/** Draws a spoke node with the radial preset's label budget. */
export function RadialSpokeNode({
  x,
  y,
  label,
  frame,
  index,
  accent,
  active,
}: Readonly<Props>): ReactNode {
  const node = GraphicThemeHooks.useGraphicProps({ name: "Node", props: {} });
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const motion = GraphicThemeHooks.useGraphicMotion();
  const nodeRadius = node.radiusXs;
  const position = getCircleNodeLabelPositions({ x, y, nodeRadius, node });
  const rise = _getRise(frame, index, motion);
  return (
    <Arrive frame={frame} index={index}>
      <NodeRings {...{ x, y, accent, active, node, scales, nodeRadius }} />
      <circle
        cx={x}
        cy={y}
        r={node.coreRadius + active * node.coreGrowth}
        fill={accent}
      />
      <Text
        role="label"
        x={position.x}
        y={position.labelY}
        anchor="middle"
        fit={_getSpokeLabelFit(index, rise)}
      >
        {label}
      </Text>
    </Arrive>
  );
}
