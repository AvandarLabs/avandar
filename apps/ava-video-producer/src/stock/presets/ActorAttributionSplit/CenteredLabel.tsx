import { getLastBaselineRise } from "../../primitives/LabelInRoom/getLastBaselineRise";
import { LabelInRoom } from "../../primitives/LabelInRoom/LabelInRoom";
import { getRoomyLabelLayout } from "../../primitives/RoomyLabel/getRoomyTypeFromRooms";
import { useCardInk } from "../../primitives/RoomyLabel/useCardInk";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { RoomyType } from "../../primitives/RoomyLabel/getRoomyTypeFromRooms";
import type { LabelCard } from "../../primitives/RoomyLabel/useCardInk";
import type { TextFitHint } from "../../textFit/textFit.types";
import type { ReactNode } from "react";

type Props = {
  text: string;
  x: number;
  width: number;
  /** The level its lines are centered on, and the height they may take. */
  middle: number;
  height: number;
  type: RoomyType;
  fit: TextFitHint;
  /** The card it stands on, or none when it stands on the stage. */
  card?: LabelCard;
};

/** Most names fit one line, and the widest letters in a row take four. */
const MAX_LINES = 4;
/** The height of capitals, and how far letters hang below their line. */
const CAPITAL = 0.72;
const TAIL = 0.25;

/** A name of one to four lines around the middle of its row or stamp. */
export function CenteredLabel({
  middle,
  height,
  type: { fontSize },
  card,
  ...label
}: Readonly<Props>): ReactNode {
  const role = GraphicThemeHooks.useGraphicTokens().text.graphic.data;
  const color = useCardInk(card);
  const layout = getRoomyLabelLayout({ ...label, role, fontSize });
  // Lines that a theme sets far apart move together until they fit.
  const mostRise = height - fontSize * (CAPITAL + TAIL);
  const rise = layout ? Math.min(getLastBaselineRise(layout), mostRise) : 0;
  return (
    <LabelInRoom
      {...label}
      {...{ color, fontSize }}
      maxLines={MAX_LINES}
      y={middle - rise / 2 + (fontSize * CAPITAL) / 2}
      bottom={middle + height / 2}
    />
  );
}
