import { ClassicFitText } from "../../primitives/FitText/ClassicFitText";
import { GenericFitText } from "../../primitives/FitText/GenericFitText";
import { measureSlotForPaint } from "../../textFit/measureSlotForPaint";
import { getWrappedSlotFromHint } from "../../textFit/textFitSlotHelpers";
import { useTextFitCollector } from "../../textFit/useTextFitCollector";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { TextFitHint } from "../../textFit/textFit.types";
import type { ReactNode } from "react";

type Props = {
  value: number;
  range: readonly [minimum: number, maximum: number];
  x: number;
  y: number;
  width: number;
  fittedSize: 18 | 20;
  anchor: "middle" | "end";
  fit: TextFitHint;
};

const MAX_ENVELOPE_TEXTS = 64;

function _getVolumeEnvelopes([minimum, maximum]: Props["range"]): string[][] {
  const firstTenth = Math.round(minimum * 10);
  const numStates = Math.round(maximum * 10) - firstTenth + 1;
  return Array.from(
    { length: Math.ceil(numStates / MAX_ENVELOPE_TEXTS) },
    (_unused, index) => {
      const start = index * MAX_ENVELOPE_TEXTS;
      const length = Math.min(MAX_ENVELOPE_TEXTS, numStates - start);
      return Array.from({ length }, (_unusedState, offset) => {
        return ((firstTenth + start + offset) / 10).toFixed(1);
      });
    },
  );
}

/** Fits each displayed tenth before painting the current animated volume. */
export function AliquotVolume({
  value,
  range,
  fit,
  fittedSize,
  ...placement
}: Readonly<Props>): ReactNode {
  const collector = useTextFitCollector();
  const role = GraphicThemeHooks.useGraphicTokens().text.graphic.data;
  const slot = getWrappedSlotFromHint({
    ...placement,
    role,
    fontSize: fittedSize,
    item: "specimen-aliquot-balance",
    tokenPath: "text.graphic.data",
    text: value.toFixed(1),
    maxLines: 1,
    normalizeWhitespace: true,
    breakLongWords: false,
    hint: fit,
  });
  const envelopes = _getVolumeEnvelopes(range);
  const fitted = envelopes.map((envelopeTexts) => {
    return measureSlotForPaint({ collector, slot: { ...slot, envelopeTexts } });
  });
  const current = fitted[0];
  if (
    !current ||
    fitted.some((measurement) => {
      return !measurement;
    })
  ) {
    return null;
  }
  return current.profile === "classic" ? (
    <ClassicFitText fitted={current} color={role.color} />
  ) : (
    <GenericFitText fitted={current} color={role.color} slotId={slot.slotId} />
  );
}
