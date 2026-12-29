import { LabelInRoom } from "../../primitives/LabelInRoom/LabelInRoom";
import type { TextFitHint } from "../../textFit/textFit.types";
import type {
  RaisedLabel as RaisedLabelPlace,
  RaisedRoom,
} from "./getRaisedLabelFromRoom";
import type { ReactNode } from "react";

type Props = {
  x: number;
  room: RaisedRoom;
  /** Where `getRaisedLabelFromRoom` puts it. Undefined paints nothing. */
  label: RaisedLabelPlace | undefined;
  fit: TextFitHint;
};

/** A label whose last line stands on its line, however many it needs. */
export function RaisedLabel({
  x,
  room: { text, width, maxLines },
  label,
  fit,
}: Readonly<Props>): ReactNode {
  return label ? (
    <LabelInRoom
      {...{ x, text, width, maxLines, fit }}
      fontSize={label.fontSize}
      y={label.y}
      bottom={label.bottom}
    />
  ) : null;
}
