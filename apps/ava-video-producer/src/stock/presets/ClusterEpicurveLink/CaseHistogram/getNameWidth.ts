import { getPaintedWidthFromLayout } from "../../../primitives/LabelInRoom/getPaintedWidthFromLayout";
import { getRoomyLabelLayout } from "../../../primitives/RoomyLabel/getRoomyTypeFromRooms";
import type { ResolvedTypeStyle } from "../../../../videoTheme/videoTheme.types";
import type { FitTextSize } from "../../../primitives/FitText/wrapTextToLines";

/** How much wider than the column a name is tried, the widest first. */
const WIDENINGS = [1.5, 1.4, 1.3, 1.2, 1.1];

type GetNameWidthOptions = {
  role: ResolvedTypeStyle;
  fontSize: FitTextSize;
  text: string;
  width: number;
  maxLines: number;
};

/**
 * The width to break a name at so that its painted lines stay in a column.
 * Letters are painted narrower than a line is broken for, so a word such as
 * "Monday" can stay whole in a column that would break it. A letter that is
 * wider than the column gets the least width that holds it.
 */
export function getNameWidth({
  role,
  fontSize,
  text,
  width,
  maxLines,
}: Readonly<GetNameWidthOptions>): number {
  // `ColumnName` moves letters closer before it refuses a name, so whether a
  // column holds one is measured without the theme's letter spacing.
  const { letterSpacing = 0, ...unspaced } = role;
  const measure = (tried: number) => {
    return getRoomyLabelLayout({
      ...{ fontSize, text, maxLines },
      role: unspaced,
      width: tried,
    });
  };
  const widths = WIDENINGS.map((share) => {
    return share * width;
  });
  // Letters that are set apart are broken at the very width of the column.
  const painted =
    letterSpacing > 0
      ? undefined
      : widths.find((tried) => {
          const layout = measure(tried);
          return (
            layout !== undefined && getPaintedWidthFromLayout(layout) <= width
          );
        });
  const holding = measure(width)
    ? width
    : [...widths].reverse().find((tried) => {
        return measure(tried) !== undefined;
      });
  return painted ?? holding ?? width;
}
