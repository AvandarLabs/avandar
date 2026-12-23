import { FitText } from "../../primitives/FitText/FitText";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { CARD, getCardX } from "./foundationGeometry";
import type { StockTextRectangle } from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "./SharedFoundation.schema";
import type { ReactNode } from "react";
/** Inputs for ApproachTrait. */
type Props = {
  approach: Input["approaches"][number];
  index: number;
  bounds: StockTextRectangle;
  opacity: number;
};
/** The trait that sets an approach apart, on that approach's card. */
export function ApproachTrait({
  approach,
  index,
  bounds,
  opacity,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  return (
    <g {...{ [`data-trait-${index}`]: true }} opacity={opacity}>
      <FitText
        text={approach.distinction}
        fit={{
          slotId: `approaches.${index}.distinction`,
          fieldPath: ["approaches", index, "distinction"],
          bounds,
        }}
        x={getCardX(index) + CARD.width / 2}
        y={285}
        width={320}
        fontSize={16}
        maxLines={3}
        anchor="middle"
        color={tokens.color.textMuted}
        breakLongWords
        normalizeWhitespace
      />
    </g>
  );
}
