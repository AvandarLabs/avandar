import { PaintedFitText } from "../../../primitives/FitText/PaintedFitText/PaintedFitText";
import { measureSlotForPaint } from "../../../textFit/measureSlotForPaint";
import { getWrappedSlotFromHint } from "../../../textFit/textFitSlotHelpers";
import { useTextFitCollector } from "../../../textFit/useTextFitCollector";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { ReactNode } from "react";

type Props = {
  state: string;
  value: string;
  x: number;
  y: number;
  width: number;
  envelopeTexts: readonly string[];
};

/** Paints ReferralLedger's count and measures every number it can display. */
export function ReferralLedgerValue({
  state,
  value,
  x,
  y,
  width,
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
    fontSize: 18,
    maxLines: 1,
    normalizeWhitespace: true,
    breakLongWords: false,
    hint: { slotId, fieldPath: ["referrals"] },
  });
  const fitted = measureSlotForPaint({
    collector,
    slot: { ...slot, envelopeTexts },
  });
  return <PaintedFitText fitted={fitted} />;
}
