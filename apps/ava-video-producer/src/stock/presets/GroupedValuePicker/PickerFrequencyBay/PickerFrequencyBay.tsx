import { prop } from "@avandar/utils";
import { SteadyRect } from "../../../primitives/SteadyShape/SteadyRect";
import { useCappedStroke } from "../../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { PICKER_BAY } from "../getPickerGroupsFromInput";
import { PICKER_CUES } from "../pickerCues.constants";
import { PickerModeGroupsLabels } from "../PickerModeGroupsLabels/PickerModeGroupsLabels";
import { PickerBayMarks } from "./PickerBayMarks";
import type { PickerBoard } from "../getPickerBoardFromInput";
import type { PickerValueGroup } from "../getPickerGroupsFromInput";
import type { PickerContact } from "../getPickerTripsFromInput";
import type { Input } from "../GroupedValuePicker.schema";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  frame: number;
  accent: string;
  board: PickerBoard;
  group: PickerValueGroup;
  /** Where and when each of its copies lands. */
  contacts: readonly PickerContact[];
  isWinner: boolean;
  /** Whether it shares the highest count with another group. */
  isTied: boolean;
};

/** Whether the bay is framed: every leading one first, then the winner. */
function _isFramed({
  frame,
  isWinner,
  isTied,
}: Readonly<Pick<Props, "frame" | "isWinner" | "isTied">>): boolean {
  return frame >= PICKER_CUES.winner
    ? isWinner
    : isTied && frame >= PICKER_CUES.tie;
}

/** Keeps the copies of one value, a mark for each and the words for them. */
export function PickerFrequencyBay(props: Readonly<Props>): ReactNode {
  const { frame, accent, group, contacts } = props;
  const { color, corner } = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const edge = useCappedStroke("hairline");
  const emphasis = useCappedStroke("emphasis");
  const radius = scales.corner(corner.chip);
  const { x, y, height } = group;
  const { width } = PICKER_BAY;
  return (
    <g data-mode-group={String(group.value)}>
      <SteadyRect
        data-mode-bay={String(group.value)}
        {...{ x, y, width, height }}
        rx={radius}
        fill={color.surface}
        stroke={color.line}
        strokeWidth={edge}
      />
      {_isFramed(props) ? (
        // The frame stays inside the edge of its bay, off the next one.
        <SteadyRect
          data-framed-group={String(group.value)}
          x={x + emphasis / 2}
          y={y + emphasis / 2}
          width={width - emphasis}
          height={height - emphasis}
          rx={radius}
          fill="none"
          stroke={accent}
          strokeWidth={emphasis}
        />
      ) : null}
      <PickerBayMarks {...{ frame, accent, group, contacts }} />
      <PickerModeGroupsLabels
        input={props.input}
        board={props.board}
        isWinner={props.isWinner}
        lastContact={Math.max(...contacts.map(prop("frame")))}
        {...{ frame, group, radius }}
      />
    </g>
  );
}
