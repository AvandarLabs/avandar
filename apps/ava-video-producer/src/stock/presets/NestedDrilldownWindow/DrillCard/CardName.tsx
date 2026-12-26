import { getLastBaselineRise } from "../../../primitives/LabelInRoom/getLastBaselineRise";
import { LabelInRoom } from "../../../primitives/LabelInRoom/LabelInRoom";
import { getRoomyLabelLayout } from "../../../primitives/RoomyLabel/getRoomyTypeFromRooms";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { CARD } from "../drillPlan/drillPlaces.constants";
import type { DrillPlan, PlanBox } from "../drillPlan/drillPlan.types";
import type { DrillTypes } from "../drillPlan/useDrillTypes";
import type { ReactNode } from "react";

type Props = {
  text: string;
  color: string | undefined;
  /** The place of its record in the input. */
  index: number;
  box: PlanBox;
  plan: DrillPlan;
  types: DrillTypes;
};

/** The height of capitals, in parts of the type size. */
const CAPITALS = 0.72;
/** The least room over and under a name. */
const MARGIN = 4;

/**
 * The name of a record in the upper part of its card. It is broken into lines
 * for the narrowest its card gets, so it looks the same all the way.
 */
export function CardName({
  text,
  color,
  index,
  box,
  plan: { cardHeight, leastCardWidth },
  types: { names: fontSize },
}: Readonly<Props>): ReactNode {
  const role = GraphicThemeHooks.useGraphicTokens().text.graphic.data;
  const width = leastCardWidth - 2 * CARD.inset;
  const layout = getRoomyLabelLayout({
    ...{ text, width, role, fontSize },
    maxLines: 2,
  });
  const capitals = CAPITALS * fontSize;
  const rise = layout ? getLastBaselineRise(layout) : 0;
  // In the middle, or as high as it gets if the lines need all the room.
  const baseline = Math.max(
    MARGIN + capitals,
    (cardHeight + capitals - rise) / 2,
  );
  const fieldPath = ["records", index, "label"];
  return (
    <LabelInRoom
      fit={{ slotId: fieldPath.join("."), fieldPath }}
      {...{ text, color, fontSize, width }}
      x={box.x + CARD.inset}
      y={box.y + baseline}
      maxLines={2}
      bottom={box.y + cardHeight - MARGIN}
    />
  );
}
