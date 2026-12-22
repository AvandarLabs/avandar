import { Motion } from "../../../motion";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { PickerObservationFlowArrow } from "./PickerObservationFlowArrow";
import { PickerObservationIdentityLines } from "./PickerObservationIdentityLines";
import { PickerObservationTile } from "./PickerObservationTile";
import { PickerObservationValue } from "./PickerObservationValue";
import type { TextFitContainer } from "../../textFit/textFit.types";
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

function _createTileContainer({
  x,
  stroke,
}: Readonly<{ x: number; stroke: number }>): TextFitContainer {
  return { left: x, top: 160, width: 144, height: 132, radius: 0, stroke };
}
/**
 * Ordered source tile with literal identity, nullable value and selection edge.
 */
export function PickerObservation(props: Readonly<Props>): ReactNode {
  const { input, index, frame, accent } = props;
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const motion = GraphicThemeHooks.useGraphicMotion();
  const observation = input.observations[index],
    x = 48 + index * 144;
  const selected = input.rule === "first" && index === 0 && frame >= 56;
  const stroke =
    scales.stroke(selected ? tokens.stroke.emphasis : tokens.stroke.hairline) /
    2;
  const container = _createTileContainer({ x, stroke });
  return (
    <g
      data-picker-observation={observation.id}
      opacity={Motion.ramp({
        frame,
        at: 13 + index * motion.stagger.list,
        dur: motion.scale(TILE_FRAMES),
        easing: motion.reveal.easing,
      })}
    >
      <PickerObservationTile
        {...{ observation, x, selected, accent, tokens, scales }}
      />
      <PickerObservationIdentityLines
        {...{ observation, x, index, container }}
      />
      <PickerObservationValue
        {...{ observation, x, index, container }}
        missingLabel={input.labels.missing}
      />
      <PickerObservationFlowArrow {...{ x, tokens }} />
    </g>
  );
}
