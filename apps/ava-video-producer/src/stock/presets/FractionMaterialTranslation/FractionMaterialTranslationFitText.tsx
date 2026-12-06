import { VIDEO_FONT_REGISTRY } from "../../../videoTheme/videoFontRegistry/VideoFonts";
import { ClassicFitText } from "../../primitives/FitText/ClassicFitText";
import { GenericFitText } from "../../primitives/FitText/GenericFitText";
import { measureSlotForPaint } from "../../textFit/measureSlotForPaint";
import { getWrappedSlotFromHint } from "../../textFit/textFitSlotHelpers";
import { useTextFitCollector } from "../../textFit/useTextFitCollector";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { FitText } from "../../primitives/FitText/FitText";
import type { TextFitContainer } from "../../textFit/textFit.types";
import type { ComponentProps, ReactNode } from "react";

type Props = Pick<
  ComponentProps<typeof FitText>,
  "text" | "x" | "y" | "width" | "fontSize" | "maxLines" | "color" | "anchor"
> & {
  slotId: string;
  fieldPath: ReadonlyArray<string | number>;
  canvasOffset: { x: number; y: number };
  container?: TextFitContainer;
};

/** Measures wrapped text at its painted canvas pose and paints it locally. */
export function FractionMaterialTranslationFitText({
  slotId,
  fieldPath,
  canvasOffset,
  container,
  color,
  ...label
}: Readonly<Props>): ReactNode {
  const collector = useTextFitCollector();
  const role = GraphicThemeHooks.useGraphicTokens().text.graphic.data;
  const checkContainer = VIDEO_FONT_REGISTRY[role.fontId].source === "curated";
  const slot = getWrappedSlotFromHint({
    ...label,
    x: label.x + canvasOffset.x,
    y: label.y + canvasOffset.y,
    tokenPath: "text.graphic.data",
    item: collector?.item ?? "fraction-material-translation",
    role,
    normalizeWhitespace: true,
    breakLongWords: true,
    hint: {
      slotId,
      fieldPath,
      container: checkContainer
        ? _toCanvasContainer(container, canvasOffset)
        : undefined,
    },
  });
  const fitted = measureSlotForPaint({ collector, slot });
  if (!fitted) {
    return null;
  }
  const positioned = { ...fitted, slot: { ...slot, x: label.x, y: label.y } };
  return positioned.profile === "classic" ? (
    <ClassicFitText fitted={positioned} color={color ?? role.color} />
  ) : (
    <GenericFitText
      fitted={positioned}
      color={color ?? role.color}
      slotId={slotId}
    />
  );
}

function _toCanvasContainer(
  container: Props["container"],
  offset: Props["canvasOffset"],
): TextFitContainer | undefined {
  return (
    container && {
      ...container,
      left: container.left + offset.x,
      top: container.top + offset.y,
    }
  );
}
