import { CueFadeIn } from "../../primitives/CueFadeIn/CueFadeIn";
import { RoomyLabel } from "../../primitives/RoomyLabel/RoomyLabel";
import { useRoomyType } from "../../primitives/RoomyLabel/useRoomyType";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getPickerValueRoom } from "./getPickerValueRoom";
import { isPickerRecordLeftOut } from "./isPickerRecordLeftOut";
import { PICKER_CUES } from "./pickerCues.constants";
import { PickerLeftOutLabel } from "./PickerLeftOutLabel";
import type { RoomyType } from "../../primitives/RoomyLabel/roomyLabelHelpers";
import type { TextFitContainer } from "../../textFit/textFit.types";
import type { Input } from "./GroupedValuePicker.schema";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  frame: number;
  x: number;
  index: number;
  container: TextFitContainer;
  /** The size of the values, in their records and on their copies. */
  type: RoomyType;
};

/** The sign for a missing value, in the corner across from the record's ID. */
const MISSING_SIGN = {
  text: "∅",
  y: 184,
  bottom: 200,
  width: 24,
  maxLines: 1,
};

/** From the left edge of a tile to its value and to its missing sign. */
const VALUE_X = 8;
const SIGN_X = 116;

/** The value of a record, or its missing sign and what the rule makes of it. */
export function PickerObservationValue(props: Readonly<Props>): ReactNode {
  const { input, frame, x, index, container, type } = props;
  const role = GraphicThemeHooks.useGraphicTokens().text.graphic.data;
  const signType = useRoomyType({ step: "md", rooms: [MISSING_SIGN] });
  const { value, id } = input.observations[index];
  const valuePath = ["observations", index, "value"];
  const slot = `observations.${index}`;
  const isMissing = value === null;
  const fieldPath = isMissing ? ["labels", "missing"] : valuePath;
  return (
    <>
      {isMissing ? (
        <RoomyLabel
          {...MISSING_SIGN}
          card="surface"
          x={x + SIGN_X}
          type={signType}
          fit={{
            slotId: `${slot}.missingMark`,
            fieldPath: valuePath,
            container,
          }}
        />
      ) : null}
      <RoomyLabel
        {...getPickerValueRoom({ input, value, role })}
        card="surface"
        x={x + VALUE_X}
        type={type}
        fit={{ slotId: `${slot}.value`, fieldPath, container }}
      />
      {isPickerRecordLeftOut({ input, value }) ? (
        <CueFadeIn
          data-left-out={id}
          frame={frame}
          cue={PICKER_CUES.leftOut}
          last={PICKER_CUES.leftOutEnd}
          step="entrance"
        >
          <PickerLeftOutLabel {...{ input, x, index, container }} />
        </CueFadeIn>
      ) : null}
    </>
  );
}
