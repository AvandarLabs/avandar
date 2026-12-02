import { GraphicThemeHooks } from "../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getCaptionTextPosition } from "./getSharedGraphicTextSlots";
import { GRAPHIC_WIDTH } from "./graphicCanvas.constants";
import { Text } from "./Text";
import type { TextFitHint } from "../textFit/textFit.types";
import type { SingleLineTextSlot } from "../contracts/stockTextLayout/stockTextLayout.types";
import type { ReactNode } from "react";

type Props = {
  children: ReactNode;
  slotContext?: SingleLineTextSlot;
  fit?: TextFitHint;
  x?: number;
  anchor?: "start" | "middle" | "end";
};

/**
 * The one-line caption, centred on the canvas at the theme's caption baseline.
 */
export function Caption({
  children,
  slotContext,
  fit,
  x = GRAPHIC_WIDTH / 2,
  anchor = "middle",
}: Readonly<Props>): ReactNode {
  const baseline =
    GraphicThemeHooks.useGraphicTokens().layout.graphic.captionBaseline;
  const position = getCaptionTextPosition({ baseline, x });
  return (
    <Text
      role="caption"
      x={position.x}
      y={position.y}
      anchor={anchor}
      slotContext={slotContext}
      fit={fit}
    >
      {children}
    </Text>
  );
}
