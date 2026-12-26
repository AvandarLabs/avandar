import { Motion } from "../../../../motion";
import { LabelSlots } from "../../../primitives/LabelSlots/LabelSlots";
import type { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { PickerValueGroup } from "../getPickerGroupsFromInput";
import type { Input } from "../GroupedValuePicker.schema";
import type { ReactNode } from "react";

type Props = {
  frame: number;
  motion: ReturnType<typeof GraphicThemeHooks.useGraphicMotion>;
  group: (readonly PickerValueGroup[])[number];
  input: Input;
  radius: number;
};

function _getGroupFit({
  group,
  observationIndex,
  radius,
}: Readonly<{
  group: PickerValueGroup;
  observationIndex: number;
  radius: number;
}>) {
  return {
    slotId: `groups.${observationIndex}.label`,
    fieldPath:
      group.value === null
        ? ["labels", "missing"]
        : ["observations", observationIndex, "value"],
    container: {
      left: group.x,
      top: group.y,
      width: 174,
      height: group.height,
      radius,
      stroke: 0.5,
    },
  };
}

/** Labels the group value and count inside its frequency bay. */
export function PickerModeGroupsLabels({
  frame,
  motion,
  group,
  input,
  radius,
}: Readonly<Props>): ReactNode {
  const observationIndex = input.observations.findIndex(({ value }) => {
    return value === group.value;
  });
  return (
    <g
      opacity={Motion.ramp({
        frame,
        at: 92,
        dur: motion.press.duration,
        easing: motion.reveal.easing,
      })}
    >
      <LabelSlots
        fits={[_getGroupFit({ group, observationIndex, radius })]}
        labels={[
          [
            group.value === null ? input.labels.missing : String(group.value),
            group.x + 8,
            group.y + 18,
            156,
            12,
            5,
          ],
        ]}
      />
    </g>
  );
}
