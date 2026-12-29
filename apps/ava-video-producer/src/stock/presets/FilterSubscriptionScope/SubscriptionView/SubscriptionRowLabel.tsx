import { LabelInRoom } from "../../../primitives/LabelInRoom/LabelInRoom";
import type { TextFitHint } from "../../../textFit/textFit.types";
import type { SubscriptionRowType } from "./useSubscriptionRowType";
import type { ReactNode } from "react";

type Props = {
  value: number;
  x: number;
  /** The baseline of the row's category, for the usual type size. */
  rowY: number;
  part: SubscriptionRowType["value"];
  type: SubscriptionRowType["type"];
  color: string | undefined;
  fit: TextFitHint;
};

/** The number of a row, or its value on the line below. */
export function SubscriptionRowLabel({
  value,
  x,
  rowY,
  part: { width, maxLines, y, bottom },
  type: { fontSize, drop },
  color,
  fit,
}: Readonly<Props>): ReactNode {
  return (
    <LabelInRoom
      {...{ x, width, maxLines, fontSize, color, fit }}
      text={String(value)}
      y={rowY + drop + y}
      bottom={rowY + bottom}
    />
  );
}
