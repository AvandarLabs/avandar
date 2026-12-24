import { CueFadeIn } from "../../../primitives/CueFadeIn/CueFadeIn";
import { RoomyLabel } from "../../../primitives/RoomyLabel/RoomyLabel";
import { useRoomyType } from "../../../primitives/RoomyLabel/useRoomyType";
import { getPickerSelectLabel } from "../getPickerSelectLabel";
import { PICKER_CUES } from "../pickerCues.constants";
import type {
  LabelRoom,
  RoomyType,
} from "../../../primitives/RoomyLabel/getRoomyTypeFromRooms";
import type { TextFitHint } from "../../../textFit/textFit.types";
import type { Input } from "../GroupedValuePicker.schema";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  frame: number;
};

const FULL_WIDTH = 864;
/** What the records are about, each on a line of its own. */
const ENTITY = { x: 48, y: 35, bottom: 60, width: FULL_WIDTH, maxLines: 1 };
const FIELD = { x: 48, y: 80, bottom: 102, width: FULL_WIDTH, maxLines: 1 };
/** The rule and what it does with missing values, side by side. */
const RULE = { x: 48, y: 120, bottom: 150, width: 390, maxLines: 2 };
const POLICY = { x: 490, y: 120, bottom: 150, width: 422, maxLines: 2 };

type HeaderLabel = {
  room: LabelRoom & { x: number };
  type: RoomyType;
  fit: TextFitHint;
};

/** Sets each line of the header as large as the theme and its room allow. */
function useHeaderLabels(input: Readonly<Input>): HeaderLabel[] {
  const entity = { ...ENTITY, text: input.labels.entity };
  const field = { ...FIELD, text: input.labels.field };
  const rule = { ...RULE, text: getPickerSelectLabel({ input, path: "rule" }) };
  const policy = {
    ...POLICY,
    text: getPickerSelectLabel({ input, path: "nullPolicy" }),
  };
  const entityType = useRoomyType({ step: "xl", rooms: [entity] });
  const fieldType = useRoomyType({ step: "md", rooms: [field] });
  const ruleType = useRoomyType({ step: "xs", rooms: [rule, policy] });
  return [
    { room: entity, type: entityType, fieldPath: ["labels", "entity"] },
    { room: field, type: fieldType, fieldPath: ["labels", "field"] },
    { room: rule, type: ruleType, fieldPath: ["rule"] },
    { room: policy, type: ruleType, fieldPath: ["nullPolicy"] },
  ].map(({ fieldPath, ...label }) => {
    return { ...label, fit: { slotId: fieldPath.join("."), fieldPath } };
  });
}

/** Names the records, their field and the rule that is applied to them. */
export function GroupedValuePickerLabels({
  input,
  frame,
}: Readonly<Props>): ReactNode {
  return (
    <CueFadeIn
      frame={frame}
      cue={PICKER_CUES.opening}
      last={PICKER_CUES.openingEnd}
      step="reveal"
    >
      {useHeaderLabels(input).map(({ room, type, fit }) => {
        return <RoomyLabel key={fit.slotId} {...room} {...{ type, fit }} />;
      })}
    </CueFadeIn>
  );
}
