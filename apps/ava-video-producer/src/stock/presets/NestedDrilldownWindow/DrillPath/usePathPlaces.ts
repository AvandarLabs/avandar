import { getPaintedWidthFromLayout } from "../../../primitives/LabelInRoom/getPaintedWidthFromLayout";
import { getRoomyLabelLayout } from "../../../primitives/RoomyLabel/roomyLabelHelpers";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { PATH_ROOMS, STAGE_X } from "../drillPlan/drillPlaces.constants";
import { getGroupNameWidth } from "../GroupName/groupNameTypeHelpers";
import type { DrillTypes } from "../drillPlan/useDrillTypes";
import type { Input } from "../NestedDrilldownWindow.schema";

/** Where the arrow before a level and the name of the level start. */
export type LevelPlace = { arrowX: number; nameX: number };

/** From the end of a name to the arrow after it. */
const ARROW_GAP = 14;
/** From the start of an arrow to the name after it. */
const NAME_GAP = 18;

/**
 * Where each level of the path stands: right after the one before it. The
 * places are the same on every frame, so a level can appear without moving
 * the others.
 */
export function usePathPlaces({
  input: { labels, selectionPath },
  types,
}: Readonly<{ input: Input; types: DrillTypes }>): LevelPlace[] {
  const theme = GraphicThemeHooks.useGraphicTheme();
  const layout = getRoomyLabelLayout({
    text: labels.root,
    width: PATH_ROOMS.root,
    maxLines: 2,
    role: theme.semantic.text.graphic.data,
    fontSize: types.heads.fontSize,
  });
  const rootWidth = layout ? getPaintedWidthFromLayout(layout) : Infinity;
  const widths = [
    Math.min(rootWidth, PATH_ROOMS.root),
    ...selectionPath.map((text) => {
      const width = getGroupNameWidth({ theme, text, type: types.groups });
      return Math.min(width, PATH_ROOMS.level);
    }),
  ];
  return selectionPath.map((_level, index) => {
    const before = widths.slice(0, index + 1).reduce((end, width) => {
      return end + width;
    }, STAGE_X.left);
    const arrowX = before + index * (ARROW_GAP + NAME_GAP) + ARROW_GAP;
    return { arrowX, nameX: arrowX + NAME_GAP };
  });
}
