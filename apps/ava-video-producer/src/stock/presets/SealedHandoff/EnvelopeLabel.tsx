import { PaintedFitText } from "../../primitives/FitText/PaintedFitText/PaintedFitText";
import {
  measureSlotForPaint,
  type SlotWitness,
} from "../../textFit/measureSlotForPaint/measureSlotForPaint";
import { useTextFitCollector } from "../../textFit/useTextFitCollector";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import {
  getEnvelopeTextSlot,
  type EnvelopeTextRoom,
} from "./getEnvelopeTextSlot";
import type { ReactNode } from "react";

type Props = EnvelopeTextRoom & {
  /** Other texts that take the same place on other frames. */
  witnesses?: readonly SlotWitness[];
  color?: string;
};

/** Measures handoff text at its painted pose, including envelope travel. */
export function EnvelopeLabel({
  witnesses,
  color,
  ...room
}: Readonly<Props>): ReactNode {
  const { x, y } = room;
  const collector = useTextFitCollector();
  const { data } = GraphicThemeHooks.useGraphicTokens().text.graphic;
  const slot = getEnvelopeTextSlot({ ...room, role: data });
  const measured = measureSlotForPaint({ collector, slot, witnesses });
  return <PaintedFitText fitted={measured} position={{ x, y }} color={color} />;
}
