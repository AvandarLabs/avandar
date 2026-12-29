import { MeasuredSvgText } from "../../../graphics-common/MeasuredSvgText";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { ReactNode } from "react";

type Props = { count: number; index: number };

/** Counts what is still on the shelf for one good. */
export function QuantityLine({ count, index }: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const role = tokens.text.graphic.data;
  const numberX = 165;
  const shelfEdge = 189;
  const tracking = Math.max(0, role.letterSpacing ?? 0);
  // Reserve space for the shelf edge even when the theme separates letters.
  const fontSize = Math.min(
    role.fontSize,
    (shelfEdge - numberX - 1.5) / (0.8 + tracking),
  );
  return (
    <MeasuredSvgText
      role="data"
      nativePresentation={{
        letterSpacing: (role.letterSpacing ?? 0) * fontSize,
      }}
      fit={{
        slotId: `contents.${index}.quantity`,
        fieldPath: ["contents", index],
      }}
    >
      <text
        x={numberX}
        y={189 + index * 78}
        data-shelf-count={count}
        fill={tokens.color.text}
        fontSize={fontSize}
        fontFamily={role.fontFamily}
        fontWeight={role.fontWeight}
      >
        {count}
      </text>
    </MeasuredSvgText>
  );
}
