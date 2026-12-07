import { ClassicFitText } from "../../primitives/FitText/ClassicFitText";
import { GenericFitText } from "../../primitives/FitText/GenericFitText";
import { measureSlotForPaint } from "../../textFit/measureSlotForPaint";
import { getWrappedSlotFromHint } from "../../textFit/textFitSlotHelpers";
import { useTextFitCollector } from "../../textFit/useTextFitCollector";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { TextFitContainer } from "../../textFit/textFit.types";
import type { ReactNode } from "react";

type Props = {
  text: string;
  y: number;
  width: number;
  fontSize: number;
  maxLines: number;
  color: string;
  fieldPath: readonly string[];
  container: TextFitContainer;
};

/**
 * Measures each SelectionCopy label at the option's canvas anchor and paints
 * it inside the option group.
 */
export function SelectionOptionLabel({
  color,
  fieldPath,
  container,
  ...label
}: Readonly<Props>): ReactNode {
  const collector = useTextFitCollector();
  const { sketch, text } = GraphicThemeHooks.useGraphicTokens();
  const slotId = fieldPath.join(".");
  const slot = getWrappedSlotFromHint({
    ...label,
    x: container.left + container.width / 2,
    role: text.graphic.data,
    item: "reject-and-replace",
    tokenPath: "text.graphic.data",
    anchor: "middle",
    breakLongWords: true,
    normalizeWhitespace: true,
    hint: {
      slotId,
      fieldPath,
      container,
      unsupportedGeometry: sketch.box.roughness ? "rough-box" : undefined,
    },
  });
  const fitted = measureSlotForPaint({ collector, slot });
  if (!fitted) {
    return null;
  }
  const localSlot = { ...fitted.slot, x: 0 };
  return fitted.profile === "classic" ? (
    <ClassicFitText fitted={{ ...fitted, slot: localSlot }} color={color} />
  ) : (
    <GenericFitText
      fitted={{ ...fitted, slot: localSlot }}
      color={color}
      slotId={slotId}
    />
  );
}
