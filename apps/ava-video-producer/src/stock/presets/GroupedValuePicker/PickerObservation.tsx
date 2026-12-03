import { Motion } from "../../../motion";
import { SketchedShape } from "../../primitives/SketchedShape";
import { StockRect } from "../../primitives/StockRect";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { PickerObservationIdentityLines } from "./PickerObservationIdentityLines";
import { PickerObservationMissingMark } from "./PickerObservationMissingMark";
import { PickerObservationValue } from "./PickerObservationValue";
import type { Input } from "./GroupedValuePicker.schema";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  index: number;
  frame: number;
  accent: string;
};

/** Frames each source tile takes to fade in. */
const TILE_FRAMES = 30;

function _getTileAppearance(
  props: Readonly<Props>,
  tokens: ReturnType<typeof GraphicThemeHooks.useGraphicTokens>,
  scales: ReturnType<typeof GraphicThemeHooks.useGraphicShapeScales>,
  motion: ReturnType<typeof GraphicThemeHooks.useGraphicMotion>,
): { x: number; opacity: number; stroke: string; strokeWidth: number } {
  const { input, index, frame, accent } = props;
  const selected = input.rule === "first" && index === 0 && frame >= 56;
  return {
    x: 48 + index * 144,
    opacity: Motion.ramp({
      frame,
      at: 13 + index * motion.stagger.list,
      dur: motion.scale(TILE_FRAMES),
      easing: motion.reveal.easing,
    }),
    stroke: selected ? accent : tokens.color.line,
    strokeWidth: scales.stroke(
      selected ? tokens.stroke.emphasis : tokens.stroke.hairline,
    ),
  };
}

/**
 * Ordered source tile with literal identity, nullable value and selection edge.
 */
export function PickerObservation(props: Readonly<Props>): ReactNode {
  const { input, index } = props;
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const motion = GraphicThemeHooks.useGraphicMotion();
  const observation = input.observations[index];
  const { x, opacity, stroke, strokeWidth } = _getTileAppearance(
    props,
    tokens,
    scales,
    motion,
  );
  const valueText =
    observation.value === null
      ? input.labels.missing
      : String(observation.value);
  return (
    <g data-picker-observation={observation.id} opacity={opacity}>
      <StockRect
        data-observation-tile={observation.id}
        x={x}
        y={160}
        width={144}
        height={132}
        fill={tokens.color.surface}
        stroke={stroke}
        strokeWidth={strokeWidth}
      />
      <PickerObservationIdentityLines id={observation.id} index={index} x={x} />
      {observation.value === null ? (
        <PickerObservationMissingMark index={index} x={x} />
      ) : null}
      <PickerObservationValue index={index} x={x} text={valueText} />
      <SketchedShape
        shape={{
          kind: "path",
          d: `M${x + 12} 315 H${x + 132} m-7 -5 l7 5 l-7 5`,
        }}
        profile={tokens.sketch.shape}
        fill="none"
        stroke={tokens.color.line}
      />
    </g>
  );
}
