import { VIDEO_FONT_REGISTRY } from "../../../videoTheme/videoFontRegistry/VideoFonts";
import { FitText } from "../../primitives/FitText/FitText";
import { getIntersectedStockBounds } from "../../primitives/getIntersectedStockBounds";
import { STOCK_TEXT_CANVAS } from "../../primitives/stockTextSlots";
import {
  getWrappedSlotFromHint,
  withContainer,
} from "../../textFit/textFitSlotHelpers";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { StockTextRectangle } from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { TextFitContainer } from "../../textFit/textFit.types";
import type { ComponentProps, ReactNode } from "react";

type Props = Pick<
  ComponentProps<typeof FitText>,
  "text" | "x" | "y" | "width" | "maxLines" | "color"
> & {
  fontSize?: ComponentProps<typeof FitText>["fontSize"];
  fieldPath: ReadonlyArray<string | number>;
  containers: readonly TextFitContainer[];
  bounds?: StockTextRectangle;
};

function _getEnclosedBounds(
  options: Parameters<typeof getWrappedSlotFromHint>[0],
  containers: readonly TextFitContainer[],
  bounds: StockTextRectangle = STOCK_TEXT_CANVAS,
): StockTextRectangle {
  const slot = getWrappedSlotFromHint(options);
  return containers.reduce((intersection, container) => {
    const enclosed = withContainer({ slot, container }).availableBounds!;
    return getIntersectedStockBounds(intersection, enclosed);
  }, bounds);
}

/** Checks curated ink inside each enclosure with the authored wrap budget. */
export function PocketFitText({
  fieldPath,
  containers,
  bounds,
  fontSize = 12,
  ...label
}: Readonly<Props>): ReactNode {
  const role = GraphicThemeHooks.useGraphicTokens().text.graphic.data;
  const slotId = fieldPath.join(".");
  const hint = { slotId, fieldPath };
  const fitBounds =
    VIDEO_FONT_REGISTRY[role.fontId].source === "curated"
      ? _getEnclosedBounds(
          {
            ...label,
            fontSize,
            role,
            item: "pocket-inference",
            tokenPath: "text.graphic.data",
            breakLongWords: true,
            normalizeWhitespace: true,
            hint,
          },
          containers,
          bounds,
        )
      : undefined;
  return (
    <FitText
      {...label}
      fontSize={fontSize}
      fit={{ ...hint, bounds: fitBounds }}
      normalizeWhitespace
      breakLongWords
    />
  );
}
