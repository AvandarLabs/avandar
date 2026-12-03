import { useStockRawTextSlot } from "../../primitives/useStockRawTextSlot";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { GeospatialRawText } from "../geospatial/GeospatialRawText";
import { SET_NOTATION_STATES } from "./QueryColumnCacheGrowthTextGeometry";
import type { ReactNode } from "react";

type Props = {
  frame: number;
  accent: string;
};

/** Renders the phase-specific set-notation badge through checked raw text. */
export function CacheSetNotation({
  frame,
  accent,
}: Readonly<Props>): ReactNode {
  const { text } = GraphicThemeHooks.useGraphicTokens();
  const baseSlot = useStockRawTextSlot("setNotation");
  const notation =
    frame < 61
      ? SET_NOTATION_STATES[0]
      : frame < 106
        ? SET_NOTATION_STATES[1]
        : SET_NOTATION_STATES[2];
  const activeSlot = { ...baseSlot, text: notation };
  return (
    <GeospatialRawText slot={activeSlot} fill={accent}>
      <text
        data-set-notation="true"
        x={60}
        y={32}
        fill={accent}
        fontSize={text.graphic.label.fontSize}
        fontFamily={text.graphic.label.fontFamily}
        fontWeight={text.graphic.label.fontWeight}
      >
        {notation}
      </text>
    </GeospatialRawText>
  );
}
