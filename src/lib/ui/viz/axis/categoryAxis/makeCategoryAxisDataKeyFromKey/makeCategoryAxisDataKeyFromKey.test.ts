import { describe, expect, it } from "vitest";
import { makeCategoryAxisDataKeyFromKey } from "@/lib/ui/viz/axis/categoryAxis/makeCategoryAxisDataKeyFromKey/makeCategoryAxisDataKeyFromKey";

describe("makeCategoryAxisDataKeyFromKey", () => {
  it("maps null and undefined category values to an empty string", () => {
    const getKey = makeCategoryAxisDataKeyFromKey("x");
    expect(getKey({ x: null })).toBe("");
    expect(getKey({ x: undefined })).toBe("");
    expect(getKey({})).toBe("");
  });

  it("stringifies booleans, bigints, and non-finite numbers", () => {
    const getKey = makeCategoryAxisDataKeyFromKey("x");
    expect(getKey({ x: true })).toBe("true");
    expect(getKey({ x: false })).toBe("false");
    expect(getKey({ x: 42n })).toBe("42");
    expect(getKey({ x: Number.NaN })).toBe("NaN");
    expect(getKey({ x: Number.POSITIVE_INFINITY })).toBe("Infinity");
  });

  it("preserves strings, finite numbers, and Date instances unchanged", () => {
    const getKey = makeCategoryAxisDataKeyFromKey("x");
    const date = new Date(Date.UTC(2026, 8, 21));
    expect(getKey({ x: "A" })).toBe("A");
    expect(getKey({ x: "" })).toBe("");
    expect(getKey({ x: 1_755_388_800_000 })).toBe(1_755_388_800_000);
    expect(getKey({ x: 2024 })).toBe(2024);
    expect(getKey({ x: 0 })).toBe(0);
    expect(getKey({ x: date })).toBe(date);
  });

  it("reads dotted column names directly as a property key", () => {
    const getKey = makeCategoryAxisDataKeyFromKey("a.b");
    expect(getKey({ "a.b": "dotted" })).toBe("dotted");
  });
});
