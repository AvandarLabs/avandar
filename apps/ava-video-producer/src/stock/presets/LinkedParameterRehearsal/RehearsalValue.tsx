import { VIDEO_FONT_REGISTRY } from "../../../videoTheme/videoFontRegistry/VideoFonts";
import { ClassicFitText } from "../../primitives/FitText/ClassicFitText";
import { GenericFitText } from "../../primitives/FitText/GenericFitText";
import { measureSlotForPaint } from "../../textFit/measureSlotForPaint";
import { getWrappedSlotFromHint } from "../../textFit/textFitSlotHelpers";
import { useTextFitCollector } from "../../textFit/useTextFitCollector";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { ReactNode } from "react";

type Props = {
  value: number;
  y: number;
  lane: readonly ["source"] | readonly ["outputs", number];
  envelopeTexts: readonly string[];
};

/** Measures every animated value using the ruler's wrapping budget. */
export function RehearsalValue({
  value,
  y,
  lane,
  envelopeTexts,
}: Readonly<Props>): ReactNode {
  const collector = useTextFitCollector();
  const role = GraphicThemeHooks.useGraphicTokens().text.graphic.data;
  const slotId = [...lane, "value"].join(".");
  const slot = getWrappedSlotFromHint({
    item: "linked-parameter-rehearsal",
    tokenPath: "text.graphic.data",
    role,
    text: String(value),
    x: 716,
    y: y + 20,
    width: 180,
    fontSize: 14,
    maxLines: 2,
    breakLongWords: true,
    normalizeWhitespace: true,
    hint: { slotId, fieldPath: lane },
  });
  const fitted = measureSlotForPaint({ collector, slot });
  if (VIDEO_FONT_REGISTRY[role.fontId].source === "curated") {
    const fitsEnvelope = [...new Set(envelopeTexts)].every((text) => {
      return (
        text === slot.text ||
        Boolean(measureSlotForPaint({ collector, slot: { ...slot, text } }))
      );
    });
    if (!fitsEnvelope) {
      return null;
    }
  }
  if (!fitted) {
    return null;
  }
  return fitted.profile === "classic" ? (
    <ClassicFitText fitted={fitted} color={role.color} />
  ) : (
    <GenericFitText fitted={fitted} color={role.color} slotId={slotId} />
  );
}
