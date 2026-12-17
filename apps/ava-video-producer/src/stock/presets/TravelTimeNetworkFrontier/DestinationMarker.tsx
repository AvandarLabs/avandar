import { Text } from "../../graphics-common/Text";
import { SketchedShape } from "../../primitives/SketchedShape";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { TextFitHint } from "../../textFit/textFit.types";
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

function _getMarkerActivity({
  reached,
  node,
  input,
  frame,
  motion,
}: Readonly<
  Pick<Props, "node" | "input" | "frame"> & {
    reached: boolean;
    motion: ReturnType<typeof GraphicThemeHooks.useGraphicMotion>;
  }
>) {
  return reached
    ? motion.ramp(
        frame,
        node.cost === 0 ? 0 : 46 + (58 * node.cost) / input.budgetMinutes,
        motion.chip,
        motion.entrance.easing,
      )
    : 0;
}

function _getMarkerFit({
  index,
  center,
  halfStroke,
  tokens,
}: Readonly<{
  index: number;
  center: { cx: number; cy: number };
  halfStroke: number;
  tokens: ReturnType<typeof GraphicThemeHooks.useGraphicTokens>;
}>): TextFitHint {
  const { textShadow, glow } = tokens.text.graphic.data;
  const hasEffect = (textShadow?.alpha ?? 0) > 0 || (glow?.opacity ?? 0) > 0;
  const unsupportedGeometry = hasEffect
    ? "text-effect"
    : tokens.sketch.shape.roughness
      ? "rough-shape"
      : undefined;
  return {
    slotId: `nodes.${index}.marker`,
    fieldPath: ["nodes", index, "id"],
    unsupportedGeometry,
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
/** A fixed marker fills only when cumulative network time reaches its node. */
export function DestinationMarker({
  node,
  index,
  input,
  frame,
  accent,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const motion = GraphicThemeHooks.useGraphicMotion();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const reached = node.cost <= input.budgetMinutes;
  const active = _getMarkerActivity({ reached, node, input, frame, motion });
  const center = { cx: 48 + node.x * 4, cy: 150 + node.y * 3.4 };
  const stroke = scales.stroke(tokens.stroke.default);
  const fit = _getMarkerFit({ index, center, halfStroke: stroke / 2, tokens });
  return (
    <g>
      <g data-reachable={reached}>
        <SketchedShape
          shape={{ kind: "circle", ...center, r: 10 }}
          profile={tokens.sketch.shape}
          fill={tokens.color.surface}
          stroke={reached ? accent : tokens.color.highlight}
          strokeWidth={stroke}
        />
      </g>
      <circle {...center} r={7} fill={accent} fillOpacity={active} />
      <Text
        x={center.cx}
        y={center.cy + 4}
        role="data"
        anchor="middle"
        fit={fit}
      >
        {index + 1}
      </Text>
    </g>
  );
}
