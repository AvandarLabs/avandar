import { VIDEO_FONT_REGISTRY } from "../../../videoTheme/videoFontRegistry/VideoFonts";
import { ClassicFitText } from "../../primitives/FitText/ClassicFitText";
import { GenericFitText } from "../../primitives/FitText/GenericFitText";
import { getStockTextPaint } from "../../primitives/stockTextSlots";
import { measureSlotForPaint } from "../../textFit/measureSlotForPaint";
import { getWrappedSlotFromHint } from "../../textFit/textFitSlotHelpers";
import { useTextFitCollector } from "../../textFit/useTextFitCollector";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { WrappedTextSlot } from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { ReactNode } from "react";

type Props = { x: number; y: number; index: number; strokeWidth: number };
const ROOF_SLOPE_LENGTH = Math.hypot(18, 17);

function _getHouseInterior(slot: WrappedTextSlot, point: Readonly<Props>) {
  const stroke = point.strokeWidth / 2;
  const top = getStockTextPaint(slot)?.yMin ?? slot.y;
  const apex = point.y - 20 + (stroke * ROOF_SLOPE_LENGTH) / 18;
  const wall = 18 - stroke;
  const roof = ((top - apex) * 18) / 17;
  const halfWidth = Math.max(0, Math.min(wall, roof));
  return {
    x: point.x - halfWidth,
    y: apex,
    width: Math.max(0.01, halfWidth * 2),
    height: point.y + 20 - stroke - apex,
  };
}

/** Fits the ordinal to the house walls and the roof slope at its ink's top. */
export function HouseholdOrdinal(props: Readonly<Props>): ReactNode {
  const collector = useTextFitCollector();
  const role = GraphicThemeHooks.useGraphicTokens().text.graphic.data;
  const { x, y, index } = props;
  const slot = getWrappedSlotFromHint({
    item: "outreach-household-revisits",
    tokenPath: "text.graphic.data",
    role,
    text: String(index + 1),
    ...{ x, y: y + 1, width: 30, fontSize: 14, maxLines: 1 },
    anchor: "middle",
    normalizeWhitespace: true,
    breakLongWords: false,
    hint: {
      slotId: `households.${index}.mapIndex`,
      fieldPath: ["households", index, "id"],
    },
  });
  const availableBounds =
    VIDEO_FONT_REGISTRY[role.fontId].source === "curated"
      ? _getHouseInterior(slot, props)
      : undefined;
  const fitted = measureSlotForPaint({
    collector,
    slot: { ...slot, availableBounds },
  });
  if (!fitted) {
    return null;
  }
  return fitted.profile === "classic" ? (
    <ClassicFitText fitted={fitted} color={role.color} />
  ) : (
    <GenericFitText fitted={fitted} color={role.color} slotId={slot.slotId} />
  );
}
