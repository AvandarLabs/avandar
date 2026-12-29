import { PICKER_CUES } from "../pickerCues.constants";
import { PickerValueCopy } from "../PickerValueCopy";
import { usePickerRecordType } from "../usePickerRecordType";
import type { PickerValueGroup } from "../getPickerGroupsFromInput";
import type { Input } from "../GroupedValuePicker.schema";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  frame: number;
  accent: string;
  groups: readonly PickerValueGroup[];
};

/** The copies of all contributing values, once they leave their records. */
export function PickerCopies({
  input,
  frame,
  accent,
  groups,
}: Readonly<Props>): ReactNode {
  const type = usePickerRecordType(input);
  return frame >= PICKER_CUES.copies
    ? input.observations.map((observation, index) => {
        return (
          <PickerValueCopy
            key={observation.id}
            {...{ input, index, frame, accent, groups, type }}
          />
        );
      })
    : null;
}
