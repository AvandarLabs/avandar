import { GraphicThemeHooks } from "../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getEyebrowTextPosition } from "./getSharedGraphicTextSlots";
import { Text } from "./Text";
import type { SingleLineTextSlot } from "../contracts/stockTextLayout/stockTextLayout.types";
import type { ReactNode } from "react";

type Props = {
  children: ReactNode;
  x?: number;
  y?: number;
  fill?: string;
  slotContext?: SingleLineTextSlot;
};
/** The small tracked label at the theme's eyebrow origin. */
export function Eyebrow({
  children,
  x,
  y,
  fill,
  slotContext,
}: Readonly<Props>): ReactNode {
  const origin =
    GraphicThemeHooks.useGraphicTokens().layout.graphic.eyebrowOrigin;
  const position = getEyebrowTextPosition({ origin, x, y });
  return (
    <Text
      role="eyebrow"
      x={position.x}
      y={position.y}
      fill={fill}
      slotContext={slotContext}
    >
      {children}
    </Text>
  );
}
