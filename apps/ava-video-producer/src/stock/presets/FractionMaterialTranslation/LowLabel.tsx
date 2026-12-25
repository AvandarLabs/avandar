import { getLastBaselineRise } from "../../primitives/LabelInRoom/getLastBaselineRise";
import { LabelInRoom } from "../../primitives/LabelInRoom/LabelInRoom";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getPaintedLabelLayout } from "./getPaintedLabelLayout";
import type { RoomyType } from "../../primitives/RoomyLabel/getRoomyTypeFromRooms";
import type { TextFitHint } from "../../textFit/textFit.types";
import type { ReactNode } from "react";

type Props = {
  text: string;
  x: number;
  /** The first baseline of a name that needs all of its room. */
  y: number;
  width: number;
  bottom: number;
  type: RoomyType;
  fit: TextFitHint;
  anchor?: "start" | "middle" | "end";
};

const MOST_LINES = 5;
/** The room under the last baseline, in type sizes. */
const DEPTH = 0.3;

/**
 * A name that stands at the bottom of its room, right over what it names. A
 * longer one grows upward. Use it over an amount or over the line of a flow.
 */
export function LowLabel({
  y,
  bottom,
  type: { fontSize, drop },
  ...label
}: Readonly<Props>): ReactNode {
  const role = GraphicThemeHooks.useGraphicTokens().text.graphic.data;
  const room = { ...label, bottom, fontSize, maxLines: MOST_LINES };
  const layout = getPaintedLabelLayout({ ...room, role, y: y + drop });
  const rise = layout ? getLastBaselineRise(layout) : 0;
  return (
    <LabelInRoom
      {...room}
      y={Math.max(y + drop, bottom - DEPTH * fontSize - rise)}
    />
  );
}
