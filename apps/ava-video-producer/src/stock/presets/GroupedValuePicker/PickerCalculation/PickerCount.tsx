import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getPickerBoardFromInput } from "../getPickerBoardFromInput";
import { PickerModeGroups } from "../PickerModeGroups";
import { PickerWinnerLine } from "../PickerWinnerLine";
import { PickerCopies } from "./PickerCopies";
import type { Input } from "../GroupedValuePicker.schema";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  frame: number;
  accent: string;
};

/** Copies of the values travel into groups that count them. */
export function PickerCount({
  input,
  frame,
  accent,
}: Readonly<Props>): ReactNode {
  const role = GraphicThemeHooks.useGraphicTokens().text.graphic.data;
  const board = getPickerBoardFromInput({
    input,
    role,
    titleSize: GraphicThemeHooks.useGraphicFontSize("md"),
    wordSize: GraphicThemeHooks.useGraphicFontSize("xs"),
  });
  const { groups } = board;
  return (
    <g data-calculation-rule={input.rule}>
      <PickerModeGroups {...{ input, board, frame, accent }} />
      <PickerCopies {...{ input, frame, accent, groups }} />
      <PickerWinnerLine {...{ groups, frame, accent }} />
    </g>
  );
}
