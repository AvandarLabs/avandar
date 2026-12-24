import { getPaintedWidthFromLayout } from "../../../primitives/LabelInRoom/getPaintedWidthFromLayout";
import { getLiteralDataTextSlot } from "../../../primitives/LiteralDataText/getLiteralDataTextSlot";
import { getRoomyLabelLayout } from "../../../primitives/RoomyLabel/getRoomyTypeFromRooms";
import { getTextFitInsideOwnBounds } from "../../../textFit/getTextFitInsideOwnBounds";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { POINT_LIST } from "../MapClusterUnfold.constants";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type { FitTextSize } from "../../../primitives/FitText/wrapTextToLines";
import type { LabelRoom } from "../../../primitives/RoomyLabel/getRoomyTypeFromRooms";
import type { Input } from "../MapClusterUnfold.schema";

/** Between the longest entry and the IDs. */
const GAP = 16;
/** The largest an ID may get beside its entry. */
const LARGEST_BESIDE = 18;
/** Under its entry, letters above the usual size are drawn at the other. */
const BELOW = { usual: 12, large: 10 };

/** Where the IDs stand in their rows, and how large they are drawn. */
export type PointIdPlace = { x: number; isBeside: boolean; scale: number };

/** How wide an ID is painted at the theme's own size. */
function _getIdWidth({
  id,
  theme,
}: Readonly<{ id: string; theme: ResolvedVideoTheme }>): number {
  const measured = getTextFitInsideOwnBounds(
    getLiteralDataTextSlot({
      ...{ theme, text: id, width: POINT_LIST.width },
      x: 0,
      y: theme.semantic.text.graphic.data.fontSize,
      item: "map-cluster-unfold",
      slotId: "points.id-width",
      fieldPath: ["points"],
    }),
  );
  return measured.ok ? getPaintedWidthFromLayout(measured.value) : Infinity;
}

/**
 * A column of IDs beside the entries, on the same baselines, or each ID under
 * its entry where the widest entry and the widest ID do not fit in one row.
 */
export function usePointIdPlace({
  input: { points, showMemberIds },
  entries,
  fontSize,
}: Readonly<{
  input: Input;
  entries: readonly LabelRoom[];
  fontSize: FitTextSize;
}>): PointIdPlace {
  const theme = GraphicThemeHooks.useGraphicTheme();
  const role = theme.semantic.text.graphic.data;
  const { x, width } = POINT_LIST;
  const below = {
    ...{ x, isBeside: false },
    scale: role.fontSize <= BELOW.usual ? 1 : BELOW.large / role.fontSize,
  };
  if (!showMemberIds) {
    return below;
  }
  const scale = Math.min(1, LARGEST_BESIDE / role.fontSize);
  const entryWidths = entries.map(({ text }) => {
    const layout = getRoomyLabelLayout({
      ...{ text, width, fontSize, role },
      maxLines: 1,
    });
    return layout ? getPaintedWidthFromLayout(layout) : Infinity;
  });
  const idWidths = points.map(({ id }) => {
    return _getIdWidth({ id, theme }) * scale;
  });
  const start = Math.max(...entryWidths) + GAP;
  return start + Math.max(...idWidths) <= width
    ? { x: x + start, isBeside: true, scale }
    : below;
}
