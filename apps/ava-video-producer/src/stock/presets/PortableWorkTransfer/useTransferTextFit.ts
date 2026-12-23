import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getFirstFittingTextBox } from "./getFirstFittingTextBox";
import type { ResolvedTypeStyle } from "../../../videoTheme/videoTheme.types";
import type { TextBox } from "./getFirstFittingTextBox";

/** One entry of a `LabelSlots` list. */
export type TransferLabel = [
  text: string,
  x: number,
  y: number,
  width: number,
  fontSize: TextBox["fontSize"],
  maxLines: number,
];

type LabelOptions = { text: string; boxes: readonly [TextBox, ...TextBox[]] };

/** Places a text in a column, as `LabelSlots` takes it. */
export function makeTransferLabel({
  text,
  box,
}: Readonly<{ text: string; box: TextBox }>): TransferLabel {
  return [text, box.x, box.y, box.width, box.fontSize, box.maxLines];
}

/** The type role of the transfer's labels, and a setter that uses it. */
export function useTransferTextFit(): {
  role: ResolvedTypeStyle;
  getLabel: (options: Readonly<LabelOptions>) => TransferLabel;
} {
  const role = GraphicThemeHooks.useGraphicTheme().semantic.text.graphic.data;
  return {
    role,
    getLabel: ({ text, boxes }) => {
      return makeTransferLabel({
        text,
        box: getFirstFittingTextBox({ text, role, boxes }),
      });
    },
  };
}
