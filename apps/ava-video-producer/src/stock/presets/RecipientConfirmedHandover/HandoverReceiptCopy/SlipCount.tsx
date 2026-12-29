import { MeasuredSvgText } from "../../../graphics-common/MeasuredSvgText";
import type { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { ReactNode } from "react";

type Props = {
  x: number;
  y: number;
  ink: string;
  index: number;
  numReceived: number;
  typeRole: ReturnType<
    typeof GraphicThemeHooks.useGraphicTokens
  >["text"]["graphic"]["secondary"];
};

/** The count of one good on a slip, right-aligned in its row. */
export function SlipCount({
  x,
  y,
  ink,
  index,
  numReceived,
  typeRole,
}: Readonly<Props>): ReactNode {
  const rowHeight = 17;
  // One line leaves vertical room between the neighboring rows' glyphs.
  const fontSize = Math.min(typeRole.fontSize, rowHeight * 0.75);
  return (
    <MeasuredSvgText
      role="secondary"
      nativePresentation={{
        letterSpacing: (typeRole.letterSpacing ?? 0) * fontSize,
      }}
      fit={{
        slotId: `receipt.copy.${x}.${index}`,
        fieldPath: ["contents", index, "selectedUnits"],
        bounds: { x: x + 48, y: y - 10, width: 54, height: rowHeight },
      }}
    >
      <text
        data-copy-count={numReceived}
        {...{ x: x + 91, y: y + 4, textAnchor: "end", fill: ink }}
        {...{
          fontSize,
          fontFamily: typeRole.fontFamily,
          fontWeight: typeRole.fontWeight,
        }}
      >
        {numReceived}
      </text>
    </MeasuredSvgText>
  );
}
