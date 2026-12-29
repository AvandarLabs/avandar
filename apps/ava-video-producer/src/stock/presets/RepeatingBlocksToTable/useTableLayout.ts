import { useMemo } from "react";
import { getRoomySizes } from "../../primitives/RoomyLabel/roomyLabelHelpers";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getTravelingLayout } from "./getTravelingLayout";
import { getWrappedLayout } from "./getWrappedLayout";
import { makeLabelMeasure } from "./makeLabelMeasure";
import type { FitTextSize } from "../../primitives/FitText/wrapTextToLines";
import type { TableLayout } from "./layout/layout.types";
import type { Input } from "./RepeatingBlocksToTable.schema";

/** The largest a section's name on a moving value is beside its value. */
const TAG_SHARE = 0.75;

/** The first result among some type sizes, the largest first. */
function _getFirst<Result>({
  sizes,
  getResult,
}: Readonly<{
  sizes: readonly FitTextSize[];
  getResult: (size: FitTextSize) => Result | undefined;
}>): Result | undefined {
  return sizes.reduce<Result | undefined>((found, size) => {
    return found ?? getResult(size);
  }, undefined);
}

/**
 * Where the sections and the table stand, at the largest type size of the
 * theme at which every value has a free way to its cell. Words that are too
 * wide for that at any size are wrapped instead, at the largest size at which
 * they stay whole.
 */
export function useTableLayout(input: Readonly<Input>): TableLayout {
  const { data } = GraphicThemeHooks.useGraphicTokens().text.graphic;
  const themeSize = GraphicThemeHooks.useGraphicFontSize("2xl");
  const themeTagSize = GraphicThemeHooks.useGraphicFontSize("xs");
  return useMemo(() => {
    const measure = makeLabelMeasure(data);
    const sizes = getRoomySizes(themeSize);
    const smallest = sizes[sizes.length - 1];
    const traveling = _getFirst({
      sizes,
      getResult: (fontSize) => {
        const [tagSize] = getRoomySizes(
          Math.min(themeTagSize, TAG_SHARE * fontSize),
        );
        return getTravelingLayout({ input, fontSize, tagSize, measure });
      },
    });
    return (
      traveling ??
      _getFirst({
        sizes,
        getResult: (fontSize) => {
          const isSmallest = fontSize === smallest;
          return getWrappedLayout({ input, fontSize, measure, isSmallest });
        },
      })!
    );
  }, [data, input, themeSize, themeTagSize]);
}
