import { z } from "zod";
import { stockContracts } from "../../registry/stockContracts";
import { makeStockDataFromContract } from "../makeStockDataFromContract/makeStockDataFromContract";
import type { StockInputByPreset, StockPresetId } from "../StockContract.types";
/** Data for ResolvedStockRequest. */
type ResolvedStockRequestResult<Id extends StockPresetId> = {
  preset: Id;
  schemaVersion: 1;
  input: StockInputByPreset[Id];
  accent?: string;
  background?: string;
};

/**
 * A validated request contains a complete independent input and explicit
 * version.
 */
export type ResolvedStockRequest = {
  [Id in StockPresetId]: ResolvedStockRequestResult<Id>;
}[StockPresetId];

/**
 * Strict transport fields shared by React, storyboard and export boundaries.
 */
export const stockRequestEnvelopeSchema = z.strictObject({
  preset: z.enum(Object.keys(stockContracts) as StockPresetId[]),
  schemaVersion: z.literal(1).default(1),
  input: z.unknown().optional(),
  accent: z
    .string()
    .regex(/^#[0-9a-fA-F]{6}$/)
    .optional(),
  background: z
    .string()
    .regex(/^#[0-9a-fA-F]{6}$/)
    .optional(),
}) satisfies z.ZodType;

/**
 * Validates a stock request where it crosses a boundary, such as a Remotion
 * stock composition's props, a storyboard shot or a stored showcase film: the
 * strict envelope, then the preset's input, or its full default when input is
 * omitted. Each bad input field is reported at its own `["input", ...path]`.
 */
export const stockRequestSchema = stockRequestEnvelopeSchema.transform(
  (request, context): ResolvedStockRequest => {
    const contract = stockContracts[request.preset];
    const candidate =
      request.input === undefined
        ? makeStockDataFromContract(contract).defaultInput
        : request.input;
    const schema = contract.inputSchema;
    const parsed = schema.safeParse(candidate);
    if (!parsed.success) {
      parsed.error.issues.forEach((issue) => {
        context.addIssue({
          code: "custom",
          path: ["input", ...issue.path],
          message: issue.message,
        });
      });
      return z.NEVER;
    }
    // Runtime validation establishes the dependent preset/input relationship.
    return { ...request, input: parsed.data } as ResolvedStockRequest;
  },
) satisfies z.ZodType;
