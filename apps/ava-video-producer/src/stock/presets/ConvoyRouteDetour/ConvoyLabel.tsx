import { VIDEO_FONT_REGISTRY } from "../../../videoTheme/videoFontRegistry/VideoFonts";
import { PaintedFitText } from "../../primitives/FitText/PaintedFitText/PaintedFitText";
import { getSlotWithRoomForSpacing } from "../../primitives/LabelInRoom/getSlotWithRoomForSpacing";
import { getTypeStyleWithRoom } from "../../primitives/LabelInRoom/getTypeStyleWithRoom";
import { STOCK_TEXT_CANVAS } from "../../primitives/stockTextSlots";
import { measureSlotForPaint } from "../../textFit/measureSlotForPaint/measureSlotForPaint";
import { getWrappedSlotFromHint } from "../../textFit/textFitSlotHelpers";
import { useTextFitCollector } from "../../textFit/useTextFitCollector";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { FitText } from "../../primitives/FitText/FitText";
import type { RoomyType } from "../../primitives/RoomyLabel/roomyLabelHelpers";
import type { ComponentProps, ReactNode } from "react";

type Props = Pick<
  ComponentProps<typeof FitText>,
  "text" | "x" | "y" | "width" | "maxLines" | "color"
> & {
  fieldPath: ReadonlyArray<string | number>;
  /** Where the room of a label ends that has something under it. */
  bottom?: number;
  /** Its size, and how much lower than `y` it starts for it. */
  type: RoomyType;
};

function _getClassicHeight(slot: ReturnType<typeof getWrappedSlotFromHint>) {
  /* oxlint-disable-next-line video-theme/no-preset-profile-branches --
     Only Classic states a label height. Curated labels use measured ink. */
  if (VIDEO_FONT_REGISTRY[slot.role.fontId].source === "curated") {
    return undefined;
  }
  // Classic height counts the first line too. The canvas checks its baseline.
  const lineHeight = slot.fontSize * (slot.role.lineHeight ?? 1.3);
  return STOCK_TEXT_CANVAS.height - slot.y + lineHeight;
}

/** Paints measured text for ConvoyCaptionSlots and ConvoyRouteLabels. */
export function ConvoyLabel({
  fieldPath,
  color,
  bottom,
  type: { fontSize, drop },
  y,
  ...label
}: Readonly<Props>): ReactNode {
  const collector = useTextFitCollector();
  const { data } = GraphicThemeHooks.useGraphicTokens().text.graphic;
  const slotId = fieldPath.join(".");
  const slot = getSlotWithRoomForSpacing({
    bottom: bottom ?? STOCK_TEXT_CANVAS.height,
    slot: getWrappedSlotFromHint({
      ...label,
      fontSize,
      y: y + drop,
      role: data,
      item: "convoy-route-detour",
      tokenPath: "text.graphic.data",
      normalizeWhitespace: true,
      breakLongWords: true,
      hint: { slotId, fieldPath, bounds: STOCK_TEXT_CANVAS },
    }),
  });
  // Without a bottom the theme's line height stays, down to the canvas edge.
  const role =
    bottom === undefined ? slot.role : getTypeStyleWithRoom({ slot, bottom });
  const fitted = measureSlotForPaint({
    collector,
    slot: { ...slot, role, height: _getClassicHeight(slot) },
  });
  return <PaintedFitText fitted={fitted} color={color} />;
}
