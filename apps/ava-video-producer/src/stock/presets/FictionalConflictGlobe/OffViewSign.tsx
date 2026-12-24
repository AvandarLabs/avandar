import { FitText } from "../../primitives/FitText/FitText";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { ReactNode } from "react";

type Props = {
  /** The place of the case in the list. */
  index: number;
  x: number;
  y: number;
};

const SIGN = { width: 260, fontSize: 12, maxLines: 1 } as const;

/** Says in a `CaseRow` that its case is on the other side of the globe. */
export function OffViewSign({ index, x, y }: Readonly<Props>): ReactNode {
  const { color } = GraphicThemeHooks.useGraphicTokens();
  return (
    <FitText
      {...SIGN}
      text="Off view"
      fit={{
        slotId: `incidents.${index}.offView`,
        fieldPath: ["incidents", index],
      }}
      x={x}
      y={y}
      color={color.textMuted}
      normalizeWhitespace
    />
  );
}
