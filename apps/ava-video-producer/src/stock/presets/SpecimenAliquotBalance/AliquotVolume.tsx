import { ClassicFitText } from "../../primitives/FitText/ClassicFitText";
import { GenericFitText } from "../../primitives/FitText/GenericFitText";
import { measureSlotForPaint } from "../../textFit/measureSlotForPaint";
import { getWrappedSlotFromHint } from "../../textFit/textFitSlotHelpers";
import { useTextFitCollector } from "../../textFit/useTextFitCollector";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { TextFitHint } from "../../textFit/textFit.types";
import type { AnimatedVolume } from "./getAliquotAnimation";
import type { ReactNode } from "react";

type Props = {
  value: AnimatedVolume;
  x: number;
  y: number;
  width: number;
  fittedSize: 18 | 20;
  anchor: "middle" | "end";
  fit: TextFitHint;
};

const MAX_ENVELOPE_TEXTS = 64;

function _getVolumeEnvelopes(witnesses: readonly string[]): string[][] {
  return Array.from(
    { length: Math.ceil(witnesses.length / MAX_ENVELOPE_TEXTS) },
    (_unused, index) => {
      const start = index * MAX_ENVELOPE_TEXTS;
      return witnesses.slice(start, start + MAX_ENVELOPE_TEXTS);
    },
  );
}

/** Fits loop witnesses before painting the current animated volume. */
export function AliquotVolume({
  value,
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
    text: value.text,
    maxLines: 1,
    normalizeWhitespace: true,
    breakLongWords: false,
    hint: fit,
  });
  const envelopes = _getVolumeEnvelopes(value.witnesses);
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
