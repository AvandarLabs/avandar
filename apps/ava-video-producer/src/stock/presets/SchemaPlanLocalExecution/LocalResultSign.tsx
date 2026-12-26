import { PaintedFitText } from "../../primitives/FitText/PaintedFitText/PaintedFitText";
import { getRoomyTypeFromRooms } from "../../primitives/RoomyLabel/roomyLabelHelpers";
import { measureSlotForPaint } from "../../textFit/measureSlotForPaint/measureSlotForPaint";
import { getWrappedSlotFromHint } from "../../textFit/textFitSlotHelpers";
import { useTextFitCollector } from "../../textFit/useTextFitCollector";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { usePanelContainer } from "./usePanelContainer";
import type { ReactNode } from "react";

type Props = {
  /** The baseline of the category that it stands before. */
  y: number;
  /** The color of the category, or none for the theme's own for exact data. */
  color: string | undefined;
};

const X = 345;
/** Its room, which ends right before the category. */
const ROOM = { text: "=", width: 14, maxLines: 1 };
/** From its baseline to the lower end of its room. */
const DEPTH = 3;
/** The type size its room is made for. */
const USUAL_SIZE = 14;

/**
 * The sign before the category under the sum, in the type of the theme's small
 * captions. It reads as one line with the category, so it has the numerals
 * and the color of exact data.
 */
export function LocalResultSign({ y, color }: Readonly<Props>): ReactNode {
  const { data, smallCaption } =
    GraphicThemeHooks.useGraphicTokens().text.graphic;
  const collector = useTextFitCollector();
  const container = usePanelContainer("local");
  const role = {
    ...smallCaption,
    fontVariantNumeric: data.fontVariantNumeric,
  };
  const { fontSize, drop } = getRoomyTypeFromRooms({
    role,
    themeSize: smallCaption.fontSize,
    usualSize: USUAL_SIZE,
    rooms: [{ ...ROOM, y, bottom: y + DEPTH }],
  });
  const fitted = measureSlotForPaint({
    collector,
    slot: getWrappedSlotFromHint({
      ...ROOM,
      ...{ role, fontSize, x: X, y: y + drop },
      item: collector?.item ?? "stock-graphic",
      tokenPath: "text.graphic.smallCaption",
      normalizeWhitespace: true,
      breakLongWords: true,
      hint: {
        slotId: "result.equals",
        fieldPath: ["request", "selectedCategory"],
        container,
      },
    }),
  });
  return <PaintedFitText fitted={fitted} color={color ?? data.color} />;
}
