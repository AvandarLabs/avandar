import { PaintedFitText } from "../FitText/PaintedFitText/PaintedFitText";
import { getLastBaselineRise } from "../LabelInRoom/getLastBaselineRise";
import { getLastLineDepthFromLayout } from "../LabelInRoom/getLastLineDepthFromLayout";
import { useLabelInRoom } from "../LabelInRoom/useLabelInRoom";
import { useCardInk } from "./useCardInk";
import type { TextFitHint } from "../../textFit/textFit.types";
import type { FitTextSize } from "../FitText/wrapTextToLines";
import type { LabelCard } from "./useCardInk";
import type { ReactNode } from "react";

/** The box a label stands in. */
export type LabelBox = {
  x: number;
  width: number;
  top: number;
  bottom: number;
};

type Props = {
  text: string;
  room: LabelBox;
  fontSize: FitTextSize;
  fit: TextFitHint;
  /** The card it stands on, or none when it stands on the stage. */
  card?: LabelCard;
};

/** How high capitals stand over their baseline, as a part of the type size. */
const CAPITALS = 0.72;
/** How high the tallest letters stand over it. */
const LETTERS = 0.8;
/** More lines than any room of a graphic holds. */
const MOST_LINES = 8;

/** A label around the middle of its room, however many lines it takes. */
export function RoomLabel({
  text,
  room: { x, width, top, bottom },
  fontSize,
  fit,
  card,
}: Readonly<Props>): ReactNode {
  const color = useCardInk(card);
  const y = top + LETTERS * fontSize;
  const fitted = useLabelInRoom({
    ...{ text, x, y, width, bottom, fontSize, fit },
    maxLines: MOST_LINES,
  });
  if (!fitted) {
    return null;
  }
  const lowest = y + getLastBaselineRise(fitted);
  const free = bottom - lowest - getLastLineDepthFromLayout(fitted);
  const center = (y - CAPITALS * fontSize + lowest) / 2;
  const shift = Math.min((top + bottom) / 2 - center, free);
  return (
    <PaintedFitText
      fitted={fitted}
      position={{ x, y: y + shift }}
      color={color}
    />
  );
}
