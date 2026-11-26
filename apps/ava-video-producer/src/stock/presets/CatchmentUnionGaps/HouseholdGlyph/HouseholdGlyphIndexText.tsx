import { GenericText } from "../../../graphics-common/GenericText";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type {
  SingleLineTextSlot,
  StockTextLayout,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { ReactNode } from "react";

type Props = {
  slot: SingleLineTextSlot;
  measured: StockTextLayout;
  index: number;
  railY: number;
};

/** Renders the checked or Classic numeric index inside a household glyph. */
export function HouseholdGlyphIndexText({
  slot,
  measured,
  index,
  railY,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  if (measured.profile === "generic") {
    return (
      <GenericText
        x={638}
        y={railY + 6}
        anchor="middle"
        fill={tokens.color.text}
        role={slot.role}
        style={measured.style}
        run={measured.layout.lines[0]?.run}
        slotId={slot.slotId}
      >
        {slot.text}
      </GenericText>
    );
  }
  return (
    <text
      x={638}
      y={railY + 6}
      fontFamily={tokens.text.graphic.data.fontFamily}
      fontWeight={tokens.text.graphic.data.fontWeight}
      fontSize={tokens.text.graphic.data.fontSize}
      textAnchor="middle"
      fill={tokens.color.text}
    >
      {index + 1}
    </text>
  );
}
