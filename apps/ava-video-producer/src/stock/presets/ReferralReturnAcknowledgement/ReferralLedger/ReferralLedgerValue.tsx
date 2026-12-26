import { PaintedFitText } from "../../../primitives/FitText/PaintedFitText/PaintedFitText";
import { getSlotWithRoomForSpacing } from "../../../primitives/LabelInRoom/getSlotWithRoomForSpacing";
import { measureSlotForPaint } from "../../../textFit/measureSlotForPaint/measureSlotForPaint";
import { getWrappedSlotFromHint } from "../../../textFit/textFitSlotHelpers";
import { useTextFitCollector } from "../../../textFit/useTextFitCollector";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { FitTextSize } from "../../../primitives/FitText/wrapTextToLines";
import type { ReactNode } from "react";

type Props = {
  state: string;
  value: string;
  x: number;
  y: number;
  width: number;
  fontSize: FitTextSize;
  envelopeTexts: readonly string[];
};

/** How much wider than the last count another one may be. */
const DIGIT_ROOM = 6;

/** Paints ReferralLedger's count and measures every number it can display. */
export function ReferralLedgerValue({
  state,
  value,
  x,
  y,
  width,
  fontSize,
  envelopeTexts,
}: Readonly<Props>): ReactNode {
  const collector = useTextFitCollector();
  const role = GraphicThemeHooks.useGraphicTokens().text.graphic.data;
  const slotId = `ledger.${state}.count`;
  const slot = getWrappedSlotFromHint({
    item: collector?.item ?? "referral-return-acknowledgement",
    tokenPath: "text.graphic.data",
    role,
    text: value,
    x,
    y,
    width,
    fontSize,
    maxLines: 1,
    normalizeWhitespace: true,
    breakLongWords: false,
    hint: { slotId, fieldPath: ["referrals"] },
  });
  // Letters only move closer in a slot that could also take a second line.
  const { role: spacedRole } = getSlotWithRoomForSpacing({
    slot: {
      ...slot,
      text: envelopeTexts[envelopeTexts.length - 1],
      width: width - DIGIT_ROOM,
      maxLines: 2,
    },
    bottom: y,
  });
  const fitted = measureSlotForPaint({
    collector,
    slot: { ...slot, role: spacedRole, envelopeTexts },
  });
  return <PaintedFitText fitted={fitted} />;
}
