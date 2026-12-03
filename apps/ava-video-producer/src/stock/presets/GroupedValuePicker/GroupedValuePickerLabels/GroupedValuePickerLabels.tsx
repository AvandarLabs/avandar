import { LabelSlots } from "../../../primitives/LabelSlots/LabelSlots";
import { useStockWrappedTextSlot } from "../../../primitives/useStockWrappedTextSlot";
import { getPickerSelectLabel } from "../GroupedValuePickerTextGeometry";
import type { Input } from "../GroupedValuePicker.schema";
import type { ReactNode } from "react";

type Props = {
  input: Input;
};

/** Renders the picker header labels with checked authored geometry. */
export function GroupedValuePickerLabels({
  input,
}: Readonly<Props>): ReactNode {
  const entitySlot = useStockWrappedTextSlot("labels.entity");
  const fieldSlot = useStockWrappedTextSlot("labels.field");
  const ruleSlot = useStockWrappedTextSlot("rule");
  const nullPolicySlot = useStockWrappedTextSlot("nullPolicy");
  return (
    <LabelSlots
      labels={[
        [input.labels.entity, 48, 35, 864, 18, 1],
        [input.labels.field, 48, 80, 864, 16, 1],
        [getPickerSelectLabel("rule", input.rule), 48, 120, 390, 14, 2],
        [
          getPickerSelectLabel("nullPolicy", input.nullPolicy),
          490,
          120,
          422,
          14,
          2,
        ],
      ]}
      slotContexts={[entitySlot, fieldSlot, ruleSlot, nullPolicySlot]}
    />
  );
}
