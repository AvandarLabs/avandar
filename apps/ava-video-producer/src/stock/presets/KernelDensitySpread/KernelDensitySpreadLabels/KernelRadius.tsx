import { ClassicFitText } from "../../../primitives/FitText/ClassicFitText";
import { GenericFitText } from "../../../primitives/FitText/GenericFitText";
import { measureSlotForPaint } from "../../../textFit/measureSlotForPaint";
import { getWrappedSlotFromHint } from "../../../textFit/textFitSlotHelpers";
import { useTextFitCollector } from "../../../textFit/useTextFitCollector";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import {
  getKernelRadiusTextFromRadius,
  withKernelRadiusEnvelope,
} from "../getKernelRadiusTextEnvelope/getKernelRadiusTextEnvelope";
import type { Input } from "../KernelDensitySpread.schema";
import type { ReactNode } from "react";

/** Measures the displayed radius and the full envelope of formatted values. */
export function KernelRadius({
  input,
  radius,
}: Readonly<{ input: Input; radius: number }>): ReactNode {
  const collector = useTextFitCollector();
  const theme = GraphicThemeHooks.useGraphicTheme();
  const role = GraphicThemeHooks.useGraphicTokens().text.graphic.data;
  const slot = getWrappedSlotFromHint({
    item: "kernel-density-spread",
    tokenPath: "text.graphic.data",
    role,
    text: getKernelRadiusTextFromRadius(radius),
    x: 610,
    y: 122,
    width: 310,
    fontSize: 20,
    maxLines: 1,
    normalizeWhitespace: true,
    breakLongWords: true,
    hint: { slotId: "radii", fieldPath: ["radii"] },
  });
  const fitted = measureSlotForPaint({
    collector,
    slot: withKernelRadiusEnvelope(slot, input, theme),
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
