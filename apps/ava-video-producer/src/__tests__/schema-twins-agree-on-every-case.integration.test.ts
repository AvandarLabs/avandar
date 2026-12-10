/*
 * The structure-only twins of the stock request, continuity and shot schemas
 * accept and refuse exactly what the schemas beside them do, and return the
 * same data, on every case the accept-set test holds.
 */
import assert from "node:assert/strict";
import test from "node:test";
import {
  continuitySchema,
  continuityStructureSchema,
} from "../continuity/continuitySchema/continuitySchema";
import {
  stockRequestSchema,
  stockRequestStructureSchema,
} from "../stock/contracts/stockRequestSchema/stockRequestSchema";
import {
  shotSchema,
  shotStructureSchema,
} from "../storyboard/schema/shotSchema/shotSchema";
import {
  ACCEPTED_STOCK_SHOT_PLAN,
  listRejectedContinuityProps,
  listRejectedStoryboards,
  listShippedContinuityProps,
  listShippedStockRequests,
  listShippedStoryboards,
  PALETTE_STOCK_REQUEST,
  REJECTED_STOCK_REQUESTS,
} from "./storyboard-and-stock-request-schemas.fixtures";
import type { z } from "zod";

function _assertSameOutcome(
  options: Readonly<{
    schemas: readonly [z.ZodType, z.ZodType];
    input: unknown;
    name: string;
  }>,
): void {
  const [first, second] = options.schemas.map((schema) => {
    return schema.safeParse(options.input);
  });
  assert.equal(first?.success, second?.success, options.name);
  assert.deepEqual(first?.data, second?.data, options.name);
}

function _listFirstShots(plans: readonly unknown[]): unknown[] {
  return plans.map((plan) => {
    return (plan as Readonly<{ shots: readonly unknown[] }>).shots[0];
  });
}

test("both stock request schemas give the same outcome and data for every case", () => {
  [
    ...listShippedStockRequests(),
    PALETTE_STOCK_REQUEST,
    ...REJECTED_STOCK_REQUESTS.map((refused) => {
      return refused.input;
    }),
  ].forEach((input, index) => {
    _assertSameOutcome({
      schemas: [stockRequestSchema, stockRequestStructureSchema],
      input,
      name: `request ${index}`,
    });
  });
});

test("both continuity schemas give the same outcome for every continuity case", () => {
  [
    ...listShippedContinuityProps(),
    ...listRejectedContinuityProps().map((refused) => {
      return refused.input;
    }),
  ].forEach((input, index) => {
    _assertSameOutcome({
      schemas: [continuitySchema, continuityStructureSchema],
      input,
      name: `continuity ${index}`,
    });
  });
});

test("both shot schemas give the same outcome for every storyboard shot", () => {
  [
    ...listShippedStoryboards().flatMap(({ raw }) => {
      return raw.shots;
    }),
    ..._listFirstShots([
      ACCEPTED_STOCK_SHOT_PLAN,
      ...listRejectedStoryboards().map((refused) => {
        return refused.input;
      }),
    ]),
  ].forEach((input, index) => {
    _assertSameOutcome({
      schemas: [shotSchema, shotStructureSchema],
      input,
      name: `shot ${index}`,
    });
  });
});
