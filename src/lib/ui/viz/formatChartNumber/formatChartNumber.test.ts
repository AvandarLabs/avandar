import { describe, expect, it } from "vitest";
import { formatChartNumber } from "@/lib/ui/viz/formatChartNumber/formatChartNumber";

describe("formatChartNumber", () => {
  it("shows no decimals for a whole number", () => {
    expect(formatChartNumber(1)).toBe("1");
    expect(formatChartNumber(1234)).toBe("1,234");
    expect(formatChartNumber(-42)).toBe("-42");
    expect(formatChartNumber(1_500_000_000)).toBe("1,500,000,000");
  });

  it("shows zero without a sign", () => {
    expect(formatChartNumber(0)).toBe("0");
    expect(formatChartNumber(-0)).toBe("0");
  });

  it("shows 3 significant figures for a fraction below 1", () => {
    expect(formatChartNumber(0.00123)).toBe("0.00123");
    expect(formatChartNumber(0.5)).toBe("0.500");
    expect(formatChartNumber(0.0042)).toBe("0.00420");
    expect(formatChartNumber(-0.00123)).toBe("-0.00123");
  });

  it("shows 2 decimals for a fraction from 1 up to a million", () => {
    expect(formatChartNumber(42.5)).toBe("42.50");
    expect(formatChartNumber(999_999.99)).toBe("999,999.99");
  });

  it("shows no decimals for a fraction above a million", () => {
    expect(formatChartNumber(1_234_567.89)).toBe("1,234,568");
  });

  it("handles non-finite and non-numeric values", () => {
    expect(formatChartNumber(NaN)).toBe("");
    expect(formatChartNumber(Infinity)).toBe("");
    expect(formatChartNumber(null)).toBe("");
    expect(formatChartNumber(undefined)).toBe("");
    expect(formatChartNumber("hello")).toBe("hello");
  });
});
