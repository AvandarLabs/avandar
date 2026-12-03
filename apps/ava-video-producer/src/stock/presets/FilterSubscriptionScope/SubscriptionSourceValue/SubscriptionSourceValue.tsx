import { FitText } from "../../../primitives/FitText/FitText";
import { LiteralDataText } from "../../../primitives/LiteralDataText/LiteralDataText";
import { useStockRawTextSlot } from "../../../primitives/useStockRawTextSlot";
import { useStockWrappedTextSlot } from "../../../primitives/useStockWrappedTextSlot";
import { GeospatialRawText } from "../../geospatial/GeospatialRawText";
import type { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { Input } from "../FilterSubscriptionScope.schema";
import type { ReactNode } from "react";

type Props = {
  record: Input["records"][number];
  excluded: boolean;
  opacity: number;
  viewIndex: number;
  x: number;
  y: number;
  accent: string;
  tokens: ReturnType<typeof GraphicThemeHooks.useGraphicTokens>;
  rowIndex: number;
  width: number;
};

/** Renders the source record with authored geometry. */
export function SubscriptionSourceValue(props: Readonly<Props>): ReactNode {
  const { record, excluded, opacity, viewIndex, x, y, accent, tokens } = props;
  const { rowIndex, width } = props;
  const prefix = `views.${viewIndex}.records.${rowIndex}`;
  const indexSlot = useStockRawTextSlot(`${prefix}.index`);
  const categorySlot = useStockRawTextSlot(`${prefix}.category`);
  const valueSlot = useStockWrappedTextSlot(`${prefix}.value`);
  return (
    <g
      data-source-record={record.id}
      data-excluded-row={excluded ? record.id : undefined}
      opacity={opacity}
    >
      <GeospatialRawText slot={indexSlot} fill={accent}>
        <text
          x={x + 9}
          y={y}
          fill={accent}
          fontSize={tokens.text.graphic.data.fontSize}
          fontWeight={tokens.text.graphic.data.fontWeight}
        >
          {rowIndex + 1}
        </text>
      </GeospatialRawText>
      <LiteralDataText
        slotContext={categorySlot}
        value={record.category}
        x={x + 30}
        y={y}
      />
      <FitText
        slotContext={valueSlot}
        text={String(record.value)}
        x={x + 30}
        y={y + 18}
        width={width - 42}
        fontSize={12}
        maxLines={2}
        normalizeWhitespace
        breakLongWords
      />
    </g>
  );
}
