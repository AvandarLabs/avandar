import { Motion } from "../../../../motion";
import { StockRect } from "../../../primitives/StockRect";
import type { TextFitContainer } from "../../../textFit/textFit.types";
import type { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { ReactNode } from "react";

type Props = {
  index: number;
  card: TextFitContainer;
  detach: ReturnType<typeof Motion.ramp>;
  tokens: ReturnType<typeof GraphicThemeHooks.useGraphicTokens>;
  atomic: ReturnType<typeof GraphicThemeHooks.useGraphicTheme>["atomic"];
};

/** Renders the feedback round with authored geometry. */
export function FeedbackNoteFeedbackRound({
  index,
  card,
  detach,
  tokens,
  atomic,
}: Readonly<Props>): ReactNode {
  return (
    <StockRect
      data-feedback-round={index}
      x={card.left}
      y={card.top}
      width={card.width}
      height={card.height}
      rx={card.radius}
      fill={tokens.color.elevated}
      stroke={tokens.color.highlight}
      strokeOpacity={Motion.mix({
        t: detach,
        from: 1,
        to: atomic.opacity["40"],
      })}
    />
  );
}
