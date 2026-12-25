import { SteadyRect } from "../../../primitives/SteadyShape/SteadyRect";
import { useCappedStroke } from "../../../primitives/useCappedStroke/useCappedStroke";
import { useQuietLineColor } from "../../../primitives/useQuietLineColor/useQuietLineColor";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { STEP_CARD } from "./getStepRooms";
import type { ReactNode } from "react";

type Props = {
  cardX: number;
  radius: number;
  isActive: boolean;
  accent: string;
};

/** The card of a step. Its edge steps back unless it is the step's turn. */
export function StepOutline({
  cardX,
  radius,
  isActive,
  accent,
}: Readonly<Props>): ReactNode {
  const { color } = GraphicThemeHooks.useGraphicTokens();
  const quiet = useQuietLineColor({ accent, on: "surface" });
  const usualStroke = useCappedStroke("default");
  const strongStroke = useCappedStroke("emphasis");
  return (
    <SteadyRect
      data-step-outline={isActive ? "active" : "waiting"}
      x={cardX}
      y={STEP_CARD.top}
      width={STEP_CARD.width}
      height={STEP_CARD.height}
      rx={radius}
      fill={color.surface}
      stroke={isActive ? accent : quiet}
      strokeWidth={isActive ? strongStroke : usualStroke}
    />
  );
}
