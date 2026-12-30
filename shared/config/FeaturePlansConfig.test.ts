import { describe, expect, it } from "vitest";
import {
  BasicPlanLimitsConfig,
  FreePlanLimitsConfig,
  PremiumPlanLimitsConfig,
} from "$/config/FeaturePlansConfig.ts";

describe("maxGeocodingLookupsPerMonth", () => {
  it("keeps the agreed monthly lookup limits 500, 5000, and 25000", () => {
    expect([
      FreePlanLimitsConfig.maxGeocodingLookupsPerMonth,
      BasicPlanLimitsConfig.maxGeocodingLookupsPerMonth,
      PremiumPlanLimitsConfig.maxGeocodingLookupsPerMonth,
    ]).toEqual([500, 5000, 25000]);
  });
});
