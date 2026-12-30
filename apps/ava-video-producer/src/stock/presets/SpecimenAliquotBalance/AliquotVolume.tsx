import { PaintedFitText } from "../../primitives/FitText/PaintedFitText/PaintedFitText";
import { getSlotWithRoomForSpacing } from "../../primitives/LabelInRoom/getSlotWithRoomForSpacing";
import { measureSlotForPaint } from "../../textFit/measureSlotForPaint/measureSlotForPaint";
import { getWrappedSlotFromHint } from "../../textFit/textFitSlotHelpers";
import { useTextFitCollector } from "../../textFit/useTextFitCollector";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { FitTextSize } from "../../primitives/FitText/wrapTextToLines";
import type { TextFitHint } from "../../textFit/textFit.types";
import type { AnimatedVolume } from "./getAliquotAnimation";
import type { ReactNode } from "react";

type Props = {
  value: Pick<AnimatedVolume, "text" | "witnesses">;
  x: number;
  y: number;
  width: number;
  fontSize: FitTextSize;
  anchor: "middle" | "end";
  fit: TextFitHint;
};

const MAX_ENVELOPE_TEXTS = 64;
/** How much wider than a row of zeros other digits may be. */
const DIGIT_ROOM = 4;

function _getVolumeEnvelopes(witnesses: readonly string[]): string[][] {
  return Array.from(
    { length: Math.ceil(witnesses.length / MAX_ENVELOPE_TEXTS) },
    (_unused, index) => {
      const start = index * MAX_ENVELOPE_TEXTS;
      return witnesses.slice(start, start + MAX_ENVELOPE_TEXTS);
    },
  );
}

/** Figures as wide as the widest witness, whichever digits it holds. */
function _getWidest(witnesses: readonly string[]): string {
  const longest = witnesses.reduce((widest, witness) => {
    return witness.length > widest.length ? witness : widest;
  });
  return longest.replaceAll(/\d/gu, "0");
}

/**
 * Fits loop witnesses before painting the current animated volume. The widest
 * one decides how far apart the letters stand, so they never move.
 */
export function AliquotVolume({
  value,
  fit,
  ...placement
}: Readonly<Props>): ReactNode {
  const collector = useTextFitCollector();
  const role = GraphicThemeHooks.useGraphicTokens().text.graphic.data;
  const slot = getWrappedSlotFromHint({
    ...placement,
    role,
    item: "specimen-aliquot-balance",
    tokenPath: "text.graphic.data",
    text: _getWidest(value.witnesses),
    maxLines: 1,
    normalizeWhitespace: true,
    breakLongWords: false,
    hint: fit,
  });
  // Letters only move closer in a slot that could also take a second line.
  const { role: spacedRole } = getSlotWithRoomForSpacing({
    slot: {
      ...slot,
      width: slot.width - DIGIT_ROOM,
      breakLongWords: true,
      maxLines: 2,
    },
    bottom: placement.y,
  });
  const envelopes = _getVolumeEnvelopes(value.witnesses);
  const fitted = envelopes.map((envelopeTexts) => {
    return measureSlotForPaint({
      collector,
      slot: {
        ...slot,
        text: value.text,
        role: spacedRole,
        envelopeTexts,
      },
    });
  });
  const isEveryEnvelopeMeasured = fitted.every(Boolean);
  return (
    <PaintedFitText fitted={isEveryEnvelopeMeasured ? fitted[0] : undefined} />
  );
}
