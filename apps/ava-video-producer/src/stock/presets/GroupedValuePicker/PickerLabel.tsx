import { LabelInRoom } from "../../primitives/LabelInRoom/LabelInRoom";
import { usePickerCardInk } from "./usePickerCardInk";
import type { TextFitHint } from "../../textFit/textFit.types";
import type { PickerRoom, PickerType } from "./getPickerLabelLayout";
import type { PickerCard } from "./usePickerCardInk";
import type { ReactNode } from "react";

type Props = PickerRoom & {
  x: number;
  type: PickerType;
  fit: TextFitHint;
  /** The card it stands on, or none when it stands on the stage. */
  card?: PickerCard;
};

/** A label of this graphic at the size its group of labels has room for. */
export function PickerLabel({
  type: { fontSize, drop },
  y,
  card,
  ...label
}: Readonly<Props>): ReactNode {
  const color = usePickerCardInk(card);
  return <LabelInRoom {...label} {...{ color, fontSize }} y={y + drop} />;
}
