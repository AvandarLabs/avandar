import { getPickedValueFromInput } from "../../../../stock/presets/GroupedValuePicker/getPickedValueFromInput";
import type { ResolvedStockRequest } from "../../../../stock/contracts/stockRequestSchema/stockRequestSchema";

type PickerInput = Extract<
  ResolvedStockRequest,
  { preset: "grouped-value-picker" }
>["input"];

/** The number a rule gives, rounded and marked as the picture writes it. */
function _getNumberText({
  value,
  rule,
}: Readonly<{ value: number; rule: PickerInput["rule"] }>): string {
  const rounded = rule === "mean" ? Number(value.toFixed(2)) : value;
  return rounded === value ? String(value) : `≈ ${rounded}`;
}

/**
 * What a picture's calculation comes to, in the picture's own words, for
 * example "10 kits" for a sum. Undefined for a preset that calculates nothing.
 *
 * `ResultTile` shows it, and `diagramSchema` refuses a result tile without it,
 * so a total beside a picture always follows from the picture's own data.
 */
export function getResultTextFromRequest({
  preset,
  input,
}: ResolvedStockRequest): string | undefined {
  if (preset !== "grouped-value-picker") {
    return undefined;
  }
  const { rule, labels } = input;
  const value = getPickedValueFromInput(input);
  return value === null
    ? labels.missing
    : `${_getNumberText({ value, rule })} ${
        rule === "count" ? labels.countUnit : labels.unit
      }`;
}
