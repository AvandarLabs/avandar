import { getPaintedWidthFromLayout } from "../../../primitives/LabelInRoom/getPaintedWidthFromLayout";
import { getRoomyLabelLayout } from "../../../primitives/RoomyLabel/getRoomyTypeFromRooms";
import type { ResolvedTypeStyle } from "../../../../videoTheme/videoTheme.types";
import type { StockTextLayout } from "../../../contracts/stockTextLayout/stockTextLayout.types";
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

function _getLayout({
  role: { letterSpacing: _letterSpacing, ...unspaced },
  ...label
}: Readonly<GetNameWidthOptions>): StockTextLayout | undefined {
  // `ColumnName` moves letters closer before it refuses a name, so whether a
  // column holds one is measured without the theme's letter spacing.
  return getRoomyLabelLayout({ ...label, role: unspaced });
}

function _getWidenedWidths(width: number): number[] {
  return WIDENINGS.map((share) => {
    return share * width;
  });
}

/**
 * The width to break a name at so that its painted lines stay in a column, or
 * undefined if there is none. Letters are painted narrower than a line is
 * broken for, so a word such as "Monday" can stay whole in a column that would
 * break it.
 */
export function getNameWidthInColumn(
  options: Readonly<GetNameWidthOptions>,
): number | undefined {
  const { role, width } = options;
  const { letterSpacing = 0 } = role;
  // Letters that are set apart are broken at the very width of the column.
  const painted =
    letterSpacing > 0
      ? undefined
      : _getWidenedWidths(width).find((tried) => {
          const layout = _getLayout({ ...options, width: tried });
          return (
            layout !== undefined && getPaintedWidthFromLayout(layout) <= width
          );
        });
  return painted ?? (_getLayout(options) ? width : undefined);
}

/**
 * The width to break a name at in its column, or a little more if the column
 * does not hold the name, as with a letter that is wider than it.
 */
export function getNameWidth(options: Readonly<GetNameWidthOptions>): number {
  const { width } = options;
  return (
    getNameWidthInColumn(options) ??
    _getWidenedWidths(width)
      .reverse()
      .find((tried) => {
        return _getLayout({ ...options, width: tried }) !== undefined;
      }) ??
    width
  );
}
