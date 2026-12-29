import { CONTEXT_FIELDS } from "./CONTEXT_FIELDS.constants";
import type { Input } from "./ChargeReferenceAlignment.schema";
/** Whether two charges are of the same case, and what they amount to. */
export type ChargeComparison = {
  isMatched: boolean;
  billed: number;
  reference: number;
  /** The larger amount, or the smallest unit when both are zero. */
  domain: number;
  /** Billed minus reference, only for the same case. */
  difference: number | undefined;
};

/** Exact context eligibility and integer minor-unit arithmetic. */
export function getComparisonFromInput(
  input: Readonly<Input>,
): ChargeComparison {
  const isMatched = CONTEXT_FIELDS.every(([key]) => {
    return input.invoice[key] === input.reference[key];
  });
  const billed = input.invoice.quantity * input.invoice.unitPriceMinor;
  const reference = input.reference.quantity * input.reference.unitPriceMinor;
  return {
    isMatched,
    billed,
    reference,
    domain: Math.max(1, billed, reference),
    difference: isMatched ? billed - reference : undefined,
  };
}
