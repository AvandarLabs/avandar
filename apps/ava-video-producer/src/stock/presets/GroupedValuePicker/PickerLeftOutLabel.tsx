import { PaintedFitText } from "../../primitives/FitText/PaintedFitText/PaintedFitText";
import { FIT_TEXT_SIZES } from "../../primitives/FitText/wrapTextToLines";
import { getRoomyLabelSlot } from "../../primitives/LabelInRoom/getRoomyLabelSlot";
import { useCardInk } from "../../primitives/RoomyLabel/useCardInk";
import { measureSlotForPaint } from "../../textFit/measureSlotForPaint/measureSlotForPaint";
import { useTextFitCollector } from "../../textFit/useTextFitCollector";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getPickerSelectLabel } from "./getPickerSelectLabel";
import type { TextFitContainer } from "../../textFit/textFit.types";
import type { Input } from "./GroupedValuePicker.schema";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  /** The left edge of the record's tile. */
  x: number;
  index: number;
  container: TextFitContainer;
};

/** The foot of a tile. */
const ROOM = { y: 285, bottom: 290, maxLines: 1 };
const INDENT = 5;
/** Classic estimates these words wider than the tile they are painted in. */
const MEASURED_WIDTH = { classic: 165, others: 137 };
/** The widest letter spacing that keeps the words in their tile, in em. */
const MOST_SPACING = 0.07;

/** Says in the rule's own words that a record does not take part. */
export function PickerLeftOutLabel({
  input,
  x,
  index,
  container,
}: Readonly<Props>): ReactNode {
  const { data } = GraphicThemeHooks.useGraphicTokens().text.graphic;
  const ink = useCardInk("surface");
  const collector = useTextFitCollector();
  const { letterSpacing = 0 } = data;
  const slot = getRoomyLabelSlot({
    ...ROOM,
    x: x + INDENT,
    text: getPickerSelectLabel({ input, path: "nullPolicy" }),
    width:
      data.fontId === "arial" ? MEASURED_WIDTH.classic : MEASURED_WIDTH.others,
    fontSize: FIT_TEXT_SIZES[0],
    role: { ...data, letterSpacing: Math.min(letterSpacing, MOST_SPACING) },
    item: collector?.item ?? "stock-graphic",
    fit: {
      slotId: `observations.${index}.leftOut`,
      fieldPath: ["nullPolicy"],
      container,
    },
  });
  return (
    <PaintedFitText
      fitted={measureSlotForPaint({ collector, slot })}
      color={ink}
    />
  );
}
