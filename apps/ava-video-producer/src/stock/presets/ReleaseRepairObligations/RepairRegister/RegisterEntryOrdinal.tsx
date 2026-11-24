import { GenericText } from "../../../graphics-common/GenericText";
import { useStockRawTextSlot } from "../../../primitives/useStockRawTextSlot";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getCheckedReleaseRawLayout } from "../ReleaseRepairTextGeometry";
import type { ReactNode } from "react";

type Props = {
  ordinal: number;
  x: number;
};

/** Renders one repair register ordinal in checked generic or Classic SVG. */
export function RegisterEntryOrdinal({
  ordinal,
  x,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const slot = useStockRawTextSlot(`register.${ordinal - 1}.ordinal`);
  const measured = getCheckedReleaseRawLayout(slot);
  if (measured.profile === "generic") {
    return (
      <GenericText
        x={slot.x}
        y={slot.y}
        anchor="start"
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
      x={x - 12}
      y={452}
      fontFamily={tokens.text.graphic.data.fontFamily}
      fontWeight={tokens.text.graphic.data.fontWeight}
      fontSize={tokens.text.graphic.data.fontSize}
      fill={tokens.text.graphic.data.color}
    >
      {ordinal}
    </text>
  );
}
