/** Coverage-specific caching for rendered stock text fit. */
import assert from "node:assert/strict";
import { test } from "node:test";
import { VideoThemeSnapshots } from "../../videoTheme/VideoThemeSnapshots/VideoThemeSnapshots";
import { stockContracts } from "../registry/stockContracts";
import { stockRenderers } from "../registry/stockRenderers/stockRenderers";
import { getStockFitFromParsedRequest } from "./getStockFitFromParsedRequest";
import type { StockRequest } from "../contracts/StockContract.types";

test("sampled and all-frame checks retain independent cached results", (context) => {
  const contract = stockContracts["metric-counter"];
  const request = {
    preset: "metric-counter",
    schemaVersion: 1,
    input: contract.defaultInput,
  } satisfies StockRequest;
  const outerSource = VideoThemeSnapshots.toSource({
    snapshot: undefined,
    overrideIds: ["cache-test"],
  });
  const theme = VideoThemeSnapshots.toResolvedTheme({
    snapshot: undefined,
    overrideIds: ["cache-test"],
  });
  const options = { contract, request, outerSource, theme, revision: "one" };
  const original = stockRenderers["metric-counter"];
  const frames: number[] = [];
  context.mock.method(
    stockRenderers,
    "metric-counter",
    (...args: Parameters<typeof original>) => {
      frames.push(args[0].frame);
      if (args[0].frame === 1) {
        throw new Error("frame one failure");
      }
      return original(...args);
    },
  );
  assert.equal(getStockFitFromParsedRequest(options).report.ok, true);
  assert.equal(frames.splice(0).length, 19);
  const all = getStockFitFromParsedRequest({
    ...options,
    frameCoverage: "all",
  });
  assert.equal(all.report.ok, false);
  assert.match(all.report.issues[0].message ?? "", /frame one failure/);
  assert.equal(frames.splice(0).length, 180);
  assert.equal(getStockFitFromParsedRequest(options).report.ok, true);
  assert.equal(frames.splice(0).length, 0);
  const repeated = getStockFitFromParsedRequest({
    ...options,
    frameCoverage: "all",
    revision: "two",
  });
  assert.equal(repeated.report.revision, "two");
  assert.equal(repeated.report.ok, false);
  assert.equal(frames.length, 0);
});
