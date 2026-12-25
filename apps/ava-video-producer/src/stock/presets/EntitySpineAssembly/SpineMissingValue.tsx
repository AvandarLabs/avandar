import { PaintedFitText } from "../../primitives/FitText/PaintedFitText/PaintedFitText";
import { getLastBaselineRise } from "../../primitives/LabelInRoom/getLastBaselineRise";
import { useLabelInRoom } from "../../primitives/LabelInRoom/useLabelInRoom";
import { getRoomyLabelLayout } from "../../primitives/RoomyLabel/getRoomyTypeFromRooms";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { SPINE_ROWS } from "./spineLayout.constants";
import { useQuietCardInk } from "./useQuietCardInk";
import type { RoomyType } from "../../primitives/RoomyLabel/getRoomyTypeFromRooms";
import type { TextFitContainer } from "../../textFit/textFit.types";
import type { ReactNode } from "react";

type Props = {
  text: string;
  rowIndex: number;
  type: RoomyType;
  container: TextFitContainer;
};

/** From the middle of a line to its baseline, as a share of its size. */
const HALF_LINE = 0.36;
/** From the lowest letters to the lower edge of the row. */
const MARGIN = 3;

/** The word for a row without any record, set like the sums of the others. */
export function SpineMissingValue({
  text,
  rowIndex,
  type: { fontSize },
  container,
}: Readonly<Props>): ReactNode {
  const role = GraphicThemeHooks.useGraphicTokens().text.graphic.data;
  const color = useQuietCardInk();
  const room = { text, width: SPINE_ROWS.valueWidth, maxLines: 3, fontSize };
  const layout = getRoomyLabelLayout({ ...room, role });
  const rise = layout ? getLastBaselineRise(layout) : 0;
  const middle = container.top + SPINE_ROWS.track;
  const fitted = useLabelInRoom({
    ...room,
    x: SPINE_ROWS.valueX,
    y: middle + HALF_LINE * fontSize - rise / 2,
    bottom: container.top + container.height - MARGIN,
    fit: {
      slotId: `entities.${rowIndex}.value`,
      fieldPath: ["field", "missingLabel"],
      container,
    },
  });
  return <PaintedFitText fitted={fitted} color={color} />;
}
