import { VIDEO_FONT_REGISTRY } from "../../../videoTheme/videoFontRegistry/VideoFonts";
import { ClassicFitText } from "../../primitives/FitText/ClassicFitText";
import { GenericFitText } from "../../primitives/FitText/GenericFitText";
import { STOCK_TEXT_CANVAS } from "../../primitives/stockTextSlots";
import { measureSlotForPaint } from "../../textFit/measureSlotForPaint";
import { getWrappedSlotFromHint } from "../../textFit/textFitSlotHelpers";
import { useTextFitCollector } from "../../textFit/useTextFitCollector";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { FitText } from "../../primitives/FitText/FitText";
import type { ComponentProps, ReactNode } from "react";

type Props = Pick<
  ComponentProps<typeof FitText>,
  "text" | "x" | "y" | "width" | "fontSize" | "maxLines" | "color"
> & { fieldPath: ReadonlyArray<string | number> };

function _getClassicHeight(slot: ReturnType<typeof getWrappedSlotFromHint>) {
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
  ...label
}: Readonly<Props>): ReactNode {
  const collector = useTextFitCollector();
  const role = GraphicThemeHooks.useGraphicTokens().text.graphic.data;
  const slotId = fieldPath.join(".");
  const slot = getWrappedSlotFromHint({
    ...label,
    role,
    item: "convoy-route-detour",
    tokenPath: "text.graphic.data",
    normalizeWhitespace: true,
    breakLongWords: true,
    hint: { slotId, fieldPath, bounds: STOCK_TEXT_CANVAS },
  });
  const fitted = measureSlotForPaint({
    collector,
    slot: { ...slot, height: _getClassicHeight(slot) },
  });
  if (!fitted) {
    return null;
  }
  const fill = color ?? role.color;
  return fitted.profile === "classic" ? (
    <ClassicFitText fitted={fitted} color={fill} />
  ) : (
    <GenericFitText fitted={fitted} color={fill} slotId={slotId} />
  );
}
