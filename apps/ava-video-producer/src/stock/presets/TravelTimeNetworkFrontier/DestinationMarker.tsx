import { Text } from "../../graphics-common/Text";
import { SketchedShape } from "../../primitives/SketchedShape";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { getTravelCostsFromInput } from "./getTravelCostsFromInput";
import type { Input } from "./TravelTimeNetworkFrontier.schema";
import type { ReactNode } from "react";

type Props = {
  node: ReturnType<typeof getTravelCostsFromInput>[number];
  index: number;
  input: Input;
  frame: number;
  accent: string;
};
/** A fixed marker fills only when cumulative network time reaches its node. */
export function DestinationMarker(props: Readonly<Props>): ReactNode {
  const { node, index, input, frame, accent } = props;
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const motion = GraphicThemeHooks.useGraphicMotion();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const reached = node.cost <= input.budgetMinutes;
  const active = reached
    ? motion.ramp(
        frame,
        node.cost === 0 ? 0 : 46 + (58 * node.cost) / input.budgetMinutes,
        motion.chip,
        motion.entrance.easing,
      )
    : 0;
  const center = { cx: 48 + node.x * 4, cy: 150 + node.y * 3.4 };
  return (
    <g>
      <g data-reachable={reached}>
        <SketchedShape
          shape={{ kind: "circle", ...center, r: 10 }}
          profile={tokens.sketch.shape}
          fill={tokens.color.surface}
          stroke={reached ? accent : tokens.color.highlight}
          strokeWidth={scales.stroke(tokens.stroke.default)}
        />
      </g>
      <circle {...center} r={7} fill={accent} fillOpacity={active} />
      <Text
        x={center.cx}
        y={center.cy + 4}
        role="data"
        anchor="middle"
        fit={_getMarkerFit(
          index,
          center,
          scales.stroke(tokens.stroke.default) / 2,
        )}
      >
        {index + 1}
      </Text>
    </g>
  );
}

function _getMarkerFit(
  index: number,
  center: { cx: number; cy: number },
  halfStroke: number,
) {
  return {
    slotId: `nodes.${index}.marker`,
    fieldPath: ["nodes", index],
    container: {
      left: center.cx - 10,
      top: center.cy - 10,
      width: 20,
      height: 20,
      radius: 10,
      stroke: halfStroke,
    },
  };
}
