import { setImmediate } from "node:timers/promises";
import { afterEach } from "vitest";
import "$/sync/__tests__/CoverageFactoryCases.ts";
import "$/sync/__tests__/CoverageInventoryCases.ts";
import "$/sync/__tests__/CoveragePolicyCases.ts";
import "$/sync/__tests__/CoverageSitesCases.ts";
import "$/sync/__tests__/CoverageProvenanceCases.ts";
import "$/sync/__tests__/CoverageWebSaveCases.ts";

afterEach(async () => {
  await setImmediate();
});
