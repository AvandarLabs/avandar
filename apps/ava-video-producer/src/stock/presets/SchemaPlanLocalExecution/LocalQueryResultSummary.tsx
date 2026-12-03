import { LiteralDataText } from "../../primitives/LiteralDataText/LiteralDataText";
import { useStockRawTextSlot } from "../../primitives/useStockRawTextSlot";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { GeospatialRawText } from "../geospatial/GeospatialRawText";
import type { ReactNode } from "react";

type Props = {
  result: number;
  selectedCategory: string;
  accent: string;
};

/** Renders the checked local numeric sum, equals sign, and literal category. */
export function LocalQueryResultSummary(props: Readonly<Props>): ReactNode {
  const { result, selectedCategory, accent } = props;
  const { text } = GraphicThemeHooks.useGraphicTokens();
  const valueSlot = useStockRawTextSlot("localResult.value");
  const equalsSlot = useStockRawTextSlot("localResult.equals");
  const categorySlot = useStockRawTextSlot("localResult.category");
  const { data, smallCaption } = text.graphic;
  return (
    <>
      <GeospatialRawText slot={valueSlot} fill={accent}>
        <text
          data-local-result={result}
          x={360}
          y={216}
          fill={accent}
          fontFamily={data.fontFamily}
          fontWeight={data.fontWeight}
          fontSize={data.fontSize}
          aria-label={String(result)}
        >
          {String(result)}
        </text>
      </GeospatialRawText>
      <GeospatialRawText slot={equalsSlot} fill={accent}>
        <text
          x={345}
          y={248}
          fill={accent}
          fontFamily={smallCaption.fontFamily}
          fontWeight={smallCaption.fontWeight}
          fontSize={smallCaption.fontSize}
        >
          {"="}
        </text>
      </GeospatialRawText>
      <LiteralDataText
        slotContext={categorySlot}
        value={selectedCategory}
        x={360}
        y={248}
      />
    </>
  );
}
