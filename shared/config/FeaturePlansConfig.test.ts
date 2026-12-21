import { describe, expect, it } from "vitest";
import {
  BasicPlanLimitsConfig,
  FreePlanLimitsConfig,
  PremiumPlanLimitsConfig,
} from "$/config/FeaturePlansConfig.ts";

describe("maxGeocodingLookupsPerMonth", () => {
  it("matches the allowances util__geocoding_monthly_allowance grants", () => {
    expect([
      FreePlanLimitsConfig.maxGeocodingLookupsPerMonth,
      BasicPlanLimitsConfig.maxGeocodingLookupsPerMonth,
      PremiumPlanLimitsConfig.maxGeocodingLookupsPerMonth,
    ]).toEqual([500, 5000, 25000]);
  });
});
