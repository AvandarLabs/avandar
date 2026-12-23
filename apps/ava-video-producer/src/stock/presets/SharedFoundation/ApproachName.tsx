import { FitText } from "../../primitives/FitText/FitText";
import { CARD, getCardX } from "./foundationGeometry";
import type { StockTextRectangle } from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "./SharedFoundation.schema";
import type { ReactNode } from "react";

type Props = {
  approach: Input["approaches"][number];
  index: number;
  bounds: StockTextRectangle;
};

/** An approach's name, at the top of its card. */
export function ApproachName({
  approach,
  index,
  bounds,
}: Readonly<Props>): ReactNode {
  return (
    <FitText
      text={approach.label}
      fit={{
        slotId: `approaches.${index}.label`,
        fieldPath: ["approaches", index, "label"],
        bounds,
      }}
      x={getCardX(index) + CARD.width / 2}
      y={220}
      width={320}
      fontSize={20}
      maxLines={3}
      anchor="middle"
      breakLongWords
      normalizeWhitespace
    />
  );
}
