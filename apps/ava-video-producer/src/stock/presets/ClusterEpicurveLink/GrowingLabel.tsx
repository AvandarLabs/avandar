import { getLastBaselineRise } from "../../primitives/LabelInRoom/getLastBaselineRise";
import { LabelInRoom } from "../../primitives/LabelInRoom/LabelInRoom";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getLabelLayout } from "./getLabelLayout";
import type { RoomyType } from "../../primitives/RoomyLabel/getRoomyTypeFromRooms";
import type { TextFitHint } from "../../textFit/textFit.types";
import type { ReactNode } from "react";

type Props = {
  text: string;
  x: number;
  /** The first baseline of a label that needs all of its room. */
  y: number;
  width: number;
  maxLines: number;
  bottom: number;
  /** The baseline of a label on one line. */
  restY: number;
  /** Whether more lines go up from there, or up and down alike. */
  grows: "up" | "both";
  type: RoomyType;
  fit: TextFitHint;
  color?: string;
};

/** A label that keeps its place beside something, however long it is. */
export function GrowingLabel({
  y,
  restY,
  grows,
  type: { fontSize, drop },
  ...label
}: Readonly<Props>): ReactNode {
  const role = GraphicThemeHooks.useGraphicTokens().text.graphic.data;
  const room = { ...label, fontSize };
  const layout = getLabelLayout({ ...room, role, y: y + drop });
  const rise = layout ? getLastBaselineRise(layout) : 0;
  const lift = grows === "up" ? rise : (rise - drop) / 2;
  return <LabelInRoom {...room} y={Math.max(y + drop, restY - lift)} />;
}
