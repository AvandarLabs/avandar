import { MeasuredSvgText } from "../../../graphics-common/MeasuredSvgText";
import { FitText } from "../../../primitives/FitText/FitText";
import { SubscriptionLiteral } from "../SubscriptionLiteral";
import type { TextFitContainer } from "../../../textFit/textFit.types";
import type { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { Input } from "../FilterSubscriptionScope.schema";
import type { ReactNode } from "react";

type Props = {
  record: Input["records"][number];
  excluded: boolean;
  opacity: number;
  x: number;
  y: number;
  accent: string;
  tokens: ReturnType<typeof GraphicThemeHooks.useGraphicTokens>;
  rowIndex: number;
  viewIndex: number;
  panel: TextFitContainer;
  width: number;
};

function _getRecordOrdinalFit({
  rowIndex,
  viewIndex,
  panel,
}: Readonly<{ rowIndex: number; viewIndex: number; panel: TextFitContainer }>) {
  return {
    slotId: `views.${viewIndex}.records.${rowIndex}.index`,
    fieldPath: ["records", rowIndex],
    container: panel,
  };
}

function _getRecordValueFit({
  rowIndex,
  viewIndex,
  panel,
}: Readonly<{ rowIndex: number; viewIndex: number; panel: TextFitContainer }>) {
  return {
    slotId: `views.${viewIndex}.records.${rowIndex}.value`,
    fieldPath: ["records", rowIndex, "value"],
    container: panel,
  };
}

/** Renders the source record with authored geometry. */
export function SubscriptionSourceValue(props: Readonly<Props>): ReactNode {
  const { record, excluded, opacity, x, y, accent, tokens } = props;
  const { rowIndex, width, viewIndex, panel } = props;
  return (
    <g
      data-source-record={record.id}
      data-excluded-row={excluded ? record.id : undefined}
      opacity={opacity}
    >
      <MeasuredSvgText
        role="data"
        fit={_getRecordOrdinalFit({ rowIndex, viewIndex, panel })}
      >
        <text
          x={x + 9}
          y={y}
          fill={accent}
          fontSize={tokens.text.graphic.data.fontSize}
          fontWeight={tokens.text.graphic.data.fontWeight}
        >
          {rowIndex + 1}
        </text>
      </MeasuredSvgText>
      <SubscriptionLiteral
        slotId={`views.${viewIndex}.records.${rowIndex}.category`}
        fieldPath={["records", rowIndex, "category"]}
        container={panel}
        value={record.category}
        x={x + 30}
        y={y}
      />
      <FitText
        fit={_getRecordValueFit({ rowIndex, viewIndex, panel })}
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
