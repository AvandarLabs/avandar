/*
 * The accept and reject sets of the stock request, continuity and storyboard
 * schemas: every shipped request example, continuity shot and storyboard
 * parses, and every refused case is reported at or under the path it names.
 */
import assert from "node:assert/strict";
import test from "node:test";
import { prop } from "@avandar/utils";
import { continuitySchema } from "../continuity/continuitySchema/continuitySchema";
import { stockRequestSchema } from "../stock/contracts/stockRequestSchema/stockRequestSchema";
import { stockContracts } from "../stock/registry/stockContracts";
import { storyboardSchema } from "../storyboard/schema/schema";
import {
  ACCEPTED_STOCK_SHOT_PLAN,
  listRejectedContinuityProps,
  listRejectedStoryboards,
  listShippedContinuityProps,
  listShippedStockRequests,
  listShippedStoryboards,
  PALETTE_STOCK_REQUEST,
  REJECTED_STOCK_REQUESTS,
  type RejectedSchemaCase,
} from "./storyboard-and-stock-request-schemas.fixtures";
import type { z } from "zod";

function _assertRefused(
  options: Readonly<{ schema: z.ZodType; refused: RejectedSchemaCase }>,
): void {
  const { schema, refused } = options;
  const result = schema.safeParse(refused.input);
  assert.equal(result.success, false, refused.name);
  const isReported = (result.error?.issues ?? []).some((issue) => {
    const issuePath = issue.path.map(String).join(".");
    return (
      (refused.path === "" ||
        issuePath === refused.path ||
        issuePath.startsWith(`${refused.path}.`)) &&
      (refused.message === undefined || issue.message === refused.message)
    );
  });
  assert.ok(isReported, `${refused.name}: no issue at ${refused.path}`);
}

test("every preset default, fixture and binding example parses as a stock request", () => {
  const requests = listShippedStockRequests();
  assert.deepEqual(
    new Set(requests.map(prop("preset"))),
    new Set(Object.keys(stockContracts)),
  );
  assert.ok(requests.length > Object.keys(stockContracts).length);
  assert.deepEqual(
    requests.filter((request) => {
      return !stockRequestSchema.safeParse(request).success;
    }),
    [],
  );
});

test("a stock request with an explicit version and both palette colours parses", () => {
  assert.equal(
    stockRequestSchema.safeParse(PALETTE_STOCK_REQUEST).success,
    true,
  );
});

test("a stock request refuses each bad envelope field or input at the path it names", () => {
  REJECTED_STOCK_REQUESTS.forEach((refused) => {
    _assertRefused({ schema: stockRequestSchema, refused });
  });
});

test("every shipped storyboard parses, including its stock and continuity shots", () => {
  const storyboards = listShippedStoryboards();
  const scenes = new Set(
    storyboards.flatMap(({ raw }) => {
      return raw.shots.map(prop("scene"));
    }),
  );
  assert.ok(scenes.has("stock") && scenes.has("continuity"));
  assert.deepEqual(
    storyboards
      .filter(({ raw }) => {
        return !storyboardSchema.safeParse(raw).success;
      })
      .map(prop("file")),
    [],
  );
});

test("a storyboard whose stock shot sets a heading and an explicit input parses", () => {
  assert.equal(
    storyboardSchema.safeParse(ACCEPTED_STOCK_SHOT_PLAN).success,
    true,
  );
});

test("a storyboard refuses each bad stock, continuity or title shot at the path it names", () => {
  listRejectedStoryboards().forEach((refused) => {
    _assertRefused({ schema: storyboardSchema, refused });
  });
});

test("every shipped continuity shot parses on its own", () => {
  const props = listShippedContinuityProps();
  assert.ok(props.length > 0);
  assert.deepEqual(
    props.filter((shotProps) => {
      return !continuitySchema.safeParse(shotProps).success;
    }),
    [],
  );
});

test("continuity refuses each bad beat or authored palette at the path it names", () => {
  listRejectedContinuityProps().forEach((refused) => {
    _assertRefused({ schema: continuitySchema, refused });
  });
});
