import { CueFadeIn } from "../../primitives/CueFadeIn/CueFadeIn";
import { RoomyLabel } from "../../primitives/RoomyLabel/RoomyLabel";
import { useRoomyType } from "../../primitives/RoomyLabel/useRoomyType";
import { PICKER_CUES } from "./pickerCues.constants";
import type { PickerValueGroup } from "./getPickerGroupsFromInput";
import type { ReactNode } from "react";

type Props = {
  frame: number;
  /** The groups that share the highest count. */
  leading: readonly PickerValueGroup[];
  /** The bottom edge of the lowest bay, or of the lowest lane of a copy. */
  bottom: number;
};

const ORDER_TEXT = "Most to least frequent";
const LOWEST = 596;
const ORDER = { x: 50, width: 205, maxLines: 2 };
const TIE = { x: 262, width: 332, maxLines: 2 };
/** From the lowest bay down to the baseline. */
const DESCENT = 16;

function _getValueText({ value }: PickerValueGroup): string {
  return value === null ? "∅" : String(value);
}

/**
 * Says how the bays are ordered, and in a tie which of the leading values
 * comes first: the smallest one, and a missing one last.
 */
export function PickerOrderLabels({
  frame,
  leading,
  bottom,
}: Readonly<Props>): ReactNode {
  const y = bottom + DESCENT;
  const order = { ...ORDER, text: ORDER_TEXT, y, bottom: LOWEST };
  const tieText = leading.slice(0, 2).map(_getValueText).join(" < ");
  const tie = { ...TIE, text: tieText, y, bottom: LOWEST };
  const isTied = leading.length > 1;
  const type = useRoomyType({
    step: "xs",
    rooms: isTied ? [order, tie] : [order],
  });
  return (
    <>
      <RoomyLabel
        {...order}
        type={type}
        fit={{ slotId: "groups.order", fieldPath: ["rule"] }}
      />
      {isTied ? (
        <CueFadeIn
          data-mode-tie="true"
          frame={frame}
          cue={PICKER_CUES.tie}
          last={PICKER_CUES.tieEnd}
          step="exit"
        >
          <RoomyLabel
            {...tie}
            type={type}
            fit={{ slotId: "groups.tie", fieldPath: ["observations"] }}
          />
        </CueFadeIn>
      ) : null}
    </>
  );
}
