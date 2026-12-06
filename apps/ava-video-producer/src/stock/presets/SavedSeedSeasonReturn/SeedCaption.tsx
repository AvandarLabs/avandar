import { ClassicFitText } from "../../primitives/FitText/ClassicFitText";
import { GenericFitText } from "../../primitives/FitText/GenericFitText";
import { measureSlotForPaint } from "../../textFit/measureSlotForPaint";
import { getWrappedSlotFromHint } from "../../textFit/textFitSlotHelpers";
import { useTextFitCollector } from "../../textFit/useTextFitCollector";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { LabelSlots } from "../../primitives/LabelSlots/LabelSlots";
import type { TextFitHint } from "../../textFit/textFit.types";
import type { ReactNode } from "react";

type Label = Parameters<typeof LabelSlots>[0]["labels"][number];

/** Measures a seed caption and its legal states before painting. */
export function SeedCaption({
  label: [text, x, y, width, fontSize, maxLines],
  fit,
}: Readonly<{ label: Label; fit: TextFitHint }>): ReactNode {
  const collector = useTextFitCollector();
  const role = GraphicThemeHooks.useGraphicTokens().text.graphic.data;
  const slot = getWrappedSlotFromHint({
    item: "saved-seed-season-return",
    tokenPath: "text.graphic.data",
    role,
    text,
    x,
    y,
    width,
    fontSize,
    maxLines,
    breakLongWords: true,
    normalizeWhitespace: true,
    hint: fit,
  });
  const fitted = measureSlotForPaint({
    collector,
    slot: { ...slot, envelopeTexts: fit.envelopeTexts },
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
