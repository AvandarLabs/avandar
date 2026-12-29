import { makeCardStage } from "../../GroupedValuePicker/__tests__/makeCardStage";
import { ChargeReferenceAlignment } from "../ChargeReferenceAlignment";
import {
  CHANGED_INPUT,
  DEFAULT_INPUT,
  DENSE_INPUT,
  MINIMUM_INPUT,
} from "../ChargeReferenceAlignment.fixtures";
import { inputSchema, type Input } from "../ChargeReferenceAlignment.schema";

/** Draws the preset under every theme its tests use. */
export const chargeStage = makeCardStage<Input>({
  presetId: "charge-reference-alignment",
  Preset: ChargeReferenceAlignment,
  inputSchema,
  typeSteps: ["3xs", "xs", "md", "xl"],
});

type Reference = Partial<Input["reference"]>;

/** The default with another reference, and anything else that differs. */
function _makeInput({
  reference,
  ...rest
}: Readonly<{ reference: Reference } & Partial<Omit<Input, "reference">>>) {
  return {
    ...DEFAULT_INPUT,
    ...rest,
    reference: { ...DEFAULT_INPUT.reference, ...reference },
  };
}

/** Inputs whose cases are the same, by the story each one tells. */
export const MATCHED_INPUTS = {
  default: DEFAULT_INPUT,
  minimum: MINIMUM_INPUT,
  dense: DENSE_INPUT,
  /** The reference is the larger amount: 60.00 against 84.00. */
  lowerBill: _makeInput({
    invoice: { ...DEFAULT_INPUT.invoice, unitPriceMinor: 6000 },
    reference: { unitPriceMinor: 8400 },
  }),
  equalAmounts: _makeInput({ reference: { unitPriceMinor: 8400 } }),
  /** The two ends of the bracket nearly touch. */
  nearlyEqual: _makeInput({ reference: { unitPriceMinor: 8399 } }),
  /** The shorter bar has no length at all. */
  noReference: _makeInput({ reference: { unitPriceMinor: 0 } }),
  hiddenDifference: _makeInput({ reference: {}, showDifference: false }),
  amountsInFocus: _makeInput({ reference: {}, focus: "amounts" }),
} satisfies Record<string, Input>;

/**
 * A frame without the lines under visible whitespace, which belong to the
 * values they stand under.
 */
export function getMarkupWithoutWhitespaceMarks(markup: string): string {
  return markup.replace(/<rect data-literal-underline=""[^>]*><\/rect>/g, "");
}

const WIDE_KEYS = "@".repeat(22);

/** Inputs whose cases differ, with the fields that do. */
export const DIFFERING_INPUTS = {
  changed: { input: CHANGED_INPUT, fields: ["payerKey"] },
  procedure: {
    input: _makeInput({ reference: { procedureCode: "demo-p1" } }),
    fields: ["procedureCode"],
  },
  provider: {
    input: _makeInput({ reference: { providerKey: "Demo clinic A " } }),
    fields: ["providerKey"],
  },
  period: {
    input: _makeInput({ reference: { periodLabel: "Demo period B" } }),
    fields: ["periodLabel"],
  },
  quantity: {
    input: _makeInput({ reference: { quantity: 2 } }),
    fields: ["quantity"],
  },
  twoDifferences: {
    input: _makeInput({
      reference: { payerKey: "Demo plan R", quantity: 2 },
    }),
    fields: ["payerKey", "quantity"],
  },
  denseDiffering: {
    input: {
      ...DENSE_INPUT,
      copy: {
        ...DENSE_INPUT.copy,
        matched: "M".repeat(32),
        difference: "Q".repeat(32),
        review: "G".repeat(52),
      },
      reference: {
        ...DENSE_INPUT.reference,
        providerKey: WIDE_KEYS,
        quantity: 4,
      },
    },
    fields: ["providerKey", "quantity"],
  },
} satisfies Record<string, { input: Input; fields: string[] }>;
