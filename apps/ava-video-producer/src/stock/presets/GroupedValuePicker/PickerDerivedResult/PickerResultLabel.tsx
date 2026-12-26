import { PaintedFitText } from "../../../primitives/FitText/PaintedFitText/PaintedFitText";
import { useCardInk } from "../../../primitives/RoomyLabel/useCardInk";
import { measureSlotForPaint } from "../../../textFit/measureSlotForPaint/measureSlotForPaint";
import { getWrappedSlotFromHint } from "../../../textFit/textFitSlotHelpers";
import { useTextFitCollector } from "../../../textFit/useTextFitCollector";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { TextFitContainer } from "../../../textFit/textFit.types";
import type { ReactNode } from "react";

/** Authored label geometry for a derived result. */
export type PickerResultLabelData = {
  text: string;
  y: number;
  fontSize: 14 | 20;
  slotId: string;
  fieldPath: ReadonlyArray<string | number>;
};
type Props = {
  offset: number;
  container: TextFitContainer;
  label: PickerResultLabelData;
};
const LABEL_X = 660;

/** Checks the label at canvas coordinates and paints it in its sliding card. */
export function PickerResultLabel({
  offset,
  container,
  label,
}: Readonly<Props>): ReactNode {
  const collector = useTextFitCollector();
  const role = GraphicThemeHooks.useGraphicTokens().text.graphic.data;
  const ink = useCardInk("elevated");
  const { slotId, fieldPath, ...copy } = label;
  const fitted = measureSlotForPaint({
    collector,
    slot: getWrappedSlotFromHint({
      ...copy,
      x: LABEL_X + offset,
      role,
      item: "grouped-value-picker",
      tokenPath: "text.graphic.data",
      width: 237,
      maxLines: 3,
      normalizeWhitespace: true,
      breakLongWords: true,
      hint: { slotId, fieldPath, container },
    }),
  });
  return (
    <PaintedFitText fitted={fitted} position={{ x: LABEL_X }} color={ink} />
  );
}
