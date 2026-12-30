import { useMemo } from "react";
import { getRoomySizes } from "../../primitives/RoomyLabel/roomyLabelHelpers";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getObservationLayout } from "./getObservationLayout";
import { makeLabelMeasure } from "./makeLabelMeasure";
import type { MeasuredCell } from "./measuredCellHelpers";
import type { ObservationLayout } from "./observationLayout/observationLayout.types";
import type { Input } from "./WideTableToObservations.schema";

/** The largest a place number is beside the value in its cell. */
const PLACE_SHARE = 0.6;

/**
 * Where the wide table and its rows stand, at the largest type of the theme at
 * which every label keeps to one line. Labels that are too long for that at
 * any size are wrapped at the smallest one.
 */
export function useObservationLayout({
  input,
  cells,
}: Readonly<{
  input: Input;
  cells: readonly MeasuredCell[];
}>): ObservationLayout {
  const { data } = GraphicThemeHooks.useGraphicTokens().text.graphic;
  const dataSize = GraphicThemeHooks.useGraphicFontSize("2xl");
  const sideSize = GraphicThemeHooks.useGraphicFontSize("md");
  const placeSize = GraphicThemeHooks.useGraphicFontSize("3xs");
  return useMemo(() => {
    const measure = makeLabelMeasure(data);
    const sizes = getRoomySizes(dataSize);
    const getLayout = (index: number): ObservationLayout | undefined => {
      const size = sizes[index];
      const [side] = getRoomySizes(Math.min(sideSize, size));
      const [place] = getRoomySizes(Math.min(placeSize, PLACE_SHARE * size));
      return getObservationLayout({
        ...{ input, cells, measure },
        type: { data: size, side, place },
        isSmallest: index === sizes.length - 1,
      });
    };
    return sizes.reduce<ObservationLayout | undefined>(
      (found, _size, index) => {
        return found ?? getLayout(index);
      },
      undefined,
    )!;
  }, [data, dataSize, sideSize, placeSize, input, cells]);
}
