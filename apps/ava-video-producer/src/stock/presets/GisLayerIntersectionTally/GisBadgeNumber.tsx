import { VIDEO_FONT_REGISTRY } from "../../../videoTheme/videoFontRegistry/VideoFonts";
import { ClassicFitText } from "../../primitives/FitText/ClassicFitText";
import { GenericFitText } from "../../primitives/FitText/GenericFitText";
import { measureSlotForPaint } from "../../textFit/measureSlotForPaint";
import { getWrappedSlotFromHint } from "../../textFit/textFitSlotHelpers";
import { useTextFitCollector } from "../../textFit/useTextFitCollector";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { ReactNode } from "react";

type Props = {
  index: number;
  x: number;
  y: number;
  radius: number;
  strokeWidth: number;
};

function _getBadgeSlot(
  { index, x, y, radius, strokeWidth }: Readonly<Props>,
  tokens: ReturnType<typeof GraphicThemeHooks.useGraphicTokens>,
) {
  const role = tokens.text.graphic.data;
  const isCurated = VIDEO_FONT_REGISTRY[role.fontId]?.source === "curated";
  return getWrappedSlotFromHint({
    text: String(index + 1),
    width: 20,
    fontSize: 12,
    maxLines: 1,
    anchor: "middle",
    normalizeWhitespace: true,
    x,
    y: y + 4,
    item: "gis-layer-intersection-tally",
    role,
    tokenPath: "text.graphic.data",
    breakLongWords: false,
    hint: {
      slotId: `households.${index}.badge`,
      fieldPath: ["households", index],
      // Outlines only constrain measured ink. Classic keeps its wrap width.
      container: isCurated
        ? {
            left: x - radius,
            top: y - radius,
            width: radius * 2,
            height: radius * 2,
            radius,
            stroke: strokeWidth / 2,
          }
        : undefined,
      unsupportedGeometry: tokens.sketch.shape.roughness
        ? "rough-shape"
        : undefined,
    },
  });
}

/** Measures the numeral at its current translation and paints it locally. */
export function GisBadgeNumber(props: Readonly<Props>): ReactNode {
  const collector = useTextFitCollector();
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const role = tokens.text.graphic.data;
  const slot = _getBadgeSlot(props, tokens);
  const fitted = measureSlotForPaint({ collector, slot });
  if (!fitted) {
    return null;
  }
  const localSlot = { ...fitted.slot, x: 0, y: 4 };
  return fitted.profile === "classic" ? (
    <ClassicFitText
      fitted={{ ...fitted, slot: localSlot }}
      color={role.color}
    />
  ) : (
    <GenericFitText
      fitted={{ ...fitted, slot: localSlot }}
      color={role.color}
      slotId={slot.slotId}
    />
  );
}
