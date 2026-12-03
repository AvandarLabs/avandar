import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getPickerCopyFromFrame } from "./getPickerCopyFromFrame";
import { PickerValueCopyCard } from "./PickerValueCopyCard";
import type { PickerValueGroup } from "./getPickerGroupsFromInput";
import type { Input } from "./GroupedValuePicker.schema";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  index: number;
  frame: number;
  accent: string;
  groups: readonly PickerValueGroup[];
};

/** A complete source value becomes a readable stack or calculation operand. */
export function PickerValueCopy({
  input,
  index,
  frame,
  accent,
  groups,
}: Readonly<Props>): ReactNode {
  const motion = GraphicThemeHooks.useGraphicMotion();
  const copy = getPickerCopyFromFrame({ input, index, frame, groups, motion });
  if (!copy) {
    return null;
  }
  return <PickerValueCopyCard index={index} copy={copy} accent={accent} />;
}
