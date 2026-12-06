import { ClassicFitText } from "../../../primitives/FitText/ClassicFitText";
import { GenericFitText } from "../../../primitives/FitText/GenericFitText";
import { measureSlotForPaint } from "../../../textFit/measureSlotForPaint";
import { getWrappedSlotFromHint } from "../../../textFit/textFitSlotHelpers";
import { useTextFitCollector } from "../../../textFit/useTextFitCollector";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { ReactNode } from "react";

type Props = {
  state: string;
  value: string | number;
  x: number;
  envelopeTexts: readonly string[];
};

/** Paints ReferralLedger's count and measures every number it can display. */
export function ReferralLedgerValue({
  state,
  value,
  x,
  envelopeTexts,
}: Readonly<Props>): ReactNode {
  const collector = useTextFitCollector();
  const role = GraphicThemeHooks.useGraphicTokens().text.graphic.data;
  const slotId = `ledger.${state}.count`;
  const slot = getWrappedSlotFromHint({
    item: collector?.item ?? "referral-return-acknowledgement",
    tokenPath: "text.graphic.data",
    role,
    text: String(value),
    x,
    y: 454,
    width: 135,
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
  if (!fitted) {
    return null;
  }
  return fitted.profile === "classic" ? (
    <ClassicFitText fitted={fitted} color={role.color} />
  ) : (
    <GenericFitText fitted={fitted} color={role.color} slotId={slotId} />
  );
}
