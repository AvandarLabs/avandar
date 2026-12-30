import { PaintedFitText } from "../../primitives/FitText/PaintedFitText/PaintedFitText";
import { measureSlotForPaint } from "../../textFit/measureSlotForPaint/measureSlotForPaint";
import { useTextFitCollector } from "../../textFit/useTextFitCollector";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getReferralLabelSlot } from "./getReferralLabelSlot";
import type { LabelRoom } from "../../primitives/LabelInRoom/getRoomyLabelSlot";
import type { ReactNode } from "react";

/**
 * A label of `ReferralReturnAcknowledgement` that keeps its words whole and
 * never runs into what stands under it.
 */
export function ReferralLabel(room: Readonly<LabelRoom>): ReactNode {
  const { data } = GraphicThemeHooks.useGraphicTokens().text.graphic;
  const collector = useTextFitCollector();
  const slot = getReferralLabelSlot({
    ...room,
    role: data,
    item: collector?.item ?? "stock-graphic",
  });
  return <PaintedFitText fitted={measureSlotForPaint({ collector, slot })} />;
}
