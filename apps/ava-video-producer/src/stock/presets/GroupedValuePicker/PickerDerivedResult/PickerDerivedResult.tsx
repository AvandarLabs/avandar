import { Motion } from "../../../../motion";
import { StockRect } from "../../../primitives/StockRect";
import { PickerResultLabels } from "./PickerResultLabels";
import type { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { GroupedValuePickerGetPickerResultCopyValue } from "../GroupedValuePicker";
import type { Input } from "../GroupedValuePicker.schema";
import type { PickerResultLabelData } from "./PickerResultLabel";
import type { ReactNode } from "react";

const RESULT_CORNER = 6;

type Props = {
  input: Input;
  accent: string;
  tokens: ReturnType<typeof GraphicThemeHooks.useGraphicTokens>;
  scales: ReturnType<typeof GraphicThemeHooks.useGraphicShapeScales>;
  value: GroupedValuePickerGetPickerResultCopyValue["value"];
  attachment: GroupedValuePickerGetPickerResultCopyValue["attachment"];
  result: GroupedValuePickerGetPickerResultCopyValue["result"];
  unit: GroupedValuePickerGetPickerResultCopyValue["unit"];
};

function _createResultContainer({
  offset,
  radius,
}: Readonly<{ offset: number; radius: number }>) {
  return {
    left: 645 + offset,
    top: 340,
    width: 267,
    height: 195,
    radius,
    stroke: 0.5,
  };
}

function _getResultLabels({
  input,
  result,
  value,
}: Readonly<Props>): PickerResultLabelData[] {
  return [
    {
      text: input.labels.result,
      y: 365,
      fontSize: 14,
      slotId: "derivedResult.label",
      fieldPath: ["labels", "result"],
    },
    {
      text: result,
      y: 422,
      fontSize: 20,
      slotId: "derivedResult.value",
      fieldPath: value === null ? ["labels", "missing"] : ["observations"],
    },
  ];
}

function _getUnitLabel({
  unit,
  rule,
}: Readonly<{ unit: string; rule: Input["rule"] }>): PickerResultLabelData {
  return {
    text: unit,
    y: 495,
    fontSize: 14,
    slotId: "derivedResult.unit",
    fieldPath: ["labels", rule === "count" ? "countUnit" : "unit"],
  };
}
/** Displays the exact aggregate, missing value, and unit. */
export function PickerDerivedResult(props: Readonly<Props>): ReactNode {
  const { input, accent, tokens, scales, value, attachment, unit } = props;
  const offset = Motion.mix({ t: attachment, from: 25, to: 0 });
  const container = _createResultContainer({
    offset,
    radius: scales.corner(RESULT_CORNER),
  });
  return (
    <>
      <g
        data-exact-result={value === null ? "null" : value}
        data-result-unit={value === null ? "" : unit}
        opacity={attachment}
        transform={`translate(${offset} 0)`}
      >
        <StockRect
          data-derived-result="true"
          x={645}
          y={340}
          width={267}
          height={195}
          rx={scales.corner(RESULT_CORNER)}
          fill={tokens.color.elevated}
          stroke={accent}
        />
        <PickerResultLabels
          offset={offset}
          container={container}
          labels={_getResultLabels(props)}
        />
        {value !== null ? (
          <PickerResultLabels
            offset={offset}
            container={container}
            labels={[_getUnitLabel({ unit, rule: input.rule })]}
          />
        ) : null}
      </g>
    </>
  );
}
