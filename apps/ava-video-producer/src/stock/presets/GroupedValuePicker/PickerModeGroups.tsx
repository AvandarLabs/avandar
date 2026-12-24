import { CueFadeIn } from "../../primitives/CueFadeIn/CueFadeIn";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getLeadingGroups } from "./getPickerBoardFromInput";
import {
  getPickerLanesBottom,
  getPickerTripsFromInput,
} from "./getPickerTripsFromInput";
import { PICKER_CUES } from "./pickerCues.constants";
import { PickerFrequencyBay } from "./PickerFrequencyBay/PickerFrequencyBay";
import { PickerOrderLabels } from "./PickerOrderLabels";
import type { PickerBoard } from "./getPickerBoardFromInput";
import type { PickerValueGroup } from "./getPickerGroupsFromInput";
import type { PickerContact, PickerTrip } from "./getPickerTripsFromInput";
import type { Input } from "./GroupedValuePicker.schema";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  board: PickerBoard;
  frame: number;
  accent: string;
};

/** Where and when each copy of one group lands. */
function _getContacts({
  input,
  trips,
  group,
}: Readonly<{
  input: Input;
  trips: readonly PickerTrip[];
  group: PickerValueGroup;
}>): PickerContact[] {
  return trips
    .filter(({ index }) => {
      return input.observations[index].value === group.value;
    })
    .map(({ y, land }) => {
      return { y, frame: land.to };
    });
}

/**
 * The groups of a count and the order they stand in. The bays wait empty. Each
 * one counts a copy on the frame it lands.
 */
export function PickerModeGroups({
  input,
  board,
  frame,
  accent,
}: Readonly<Props>): ReactNode {
  const motion = GraphicThemeHooks.useGraphicMotion();
  const { groups } = board;
  const trips = getPickerTripsFromInput({ input, groups, motion });
  const leading = getLeadingGroups(groups);
  return (
    <CueFadeIn
      frame={frame}
      cue={PICKER_CUES.board}
      last={PICKER_CUES.openingEnd}
      step="reveal"
    >
      {groups.map((group, rank) => {
        return (
          <PickerFrequencyBay
            key={String(group.value)}
            {...{ input, frame, accent, board, group }}
            contacts={_getContacts({ input, trips, group })}
            isWinner={rank === 0}
            isTied={leading.length > 1 && leading.includes(group)}
          />
        );
      })}
      {/* One group alone has no order. */}
      {groups.length > 1 ? (
        <PickerOrderLabels
          {...{ frame, leading }}
          bottom={Math.max(board.bottom, getPickerLanesBottom(trips.length))}
        />
      ) : null}
    </CueFadeIn>
  );
}
