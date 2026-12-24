import { getCueProgress } from "../../primitives/CueFadeIn/getCueProgress";
import { useCappedStroke } from "../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { PICKER_CUES } from "./pickerCues.constants";
import { PickerObservationFlowArrow } from "./PickerObservationFlowArrow";
import { PickerObservationIdentityLines } from "./PickerObservationIdentityLines";
import { PickerObservationTile } from "./PickerObservationTile";
import { PickerObservationValue } from "./PickerObservationValue";
import type { RoomyType } from "../../primitives/RoomyLabel/getRoomyTypeFromRooms";
import type { TextFitContainer } from "../../textFit/textFit.types";
import type { Input } from "./GroupedValuePicker.schema";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  index: number;
  frame: number;
  accent: string;
  /** The size of the values, in their records and on their copies. */
  type: RoomyType;
};
/** Frames each source tile takes to fade in, and the first of them. */
const TILE = { cue: 13, frames: 30, mostSpread: 10 };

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
  const { input, index, frame, accent, type } = props;
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const motion = GraphicThemeHooks.useGraphicMotion();
  const observation = input.observations[index],
    x = 48 + index * 144;
  const selected =
    input.rule === "first" && index === 0 && frame >= PICKER_CUES.copies;
  const strokeWidth = useCappedStroke(selected ? "emphasis" : "hairline");
  const container = _createTileContainer({ x, stroke: strokeWidth / 2 });
  const step = Math.min(
    motion.stagger.list || 0,
    TILE.mostSpread / (input.observations.length - 1),
  );
  // The arrows lead to a calculation. A count has groups to go to instead.
  const hasArrow = input.showCalculation && input.rule !== "most-frequent";
  return (
    <g
      data-picker-observation={observation.id}
      opacity={getCueProgress({
        frame,
        cue: TILE.cue + index * step,
        frames: motion.scale(TILE.frames),
        last: PICKER_CUES.openingEnd,
        easing: motion.reveal.easing,
      })}
    >
      <PickerObservationTile
        {...{ observation, x, selected, accent, tokens, strokeWidth }}
      />
      <PickerObservationIdentityLines
        {...{ observation, x, index, container }}
      />
      <PickerObservationValue
        {...{ input, frame, x, index, container, type }}
      />
      {hasArrow ? <PickerObservationFlowArrow {...{ x, tokens }} /> : null}
    </g>
  );
}
