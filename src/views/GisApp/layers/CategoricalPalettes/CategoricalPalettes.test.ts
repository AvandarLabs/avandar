import { describe, expect, it } from "vitest";
import { CategoricalPalettes } from "@/views/GisApp/layers/CategoricalPalettes/CategoricalPalettes";

describe("CategoricalPalettes", () => {
  it("exposes 10 unique colorblind-safe defaults distinct from Other and No Data", () => {
    expect(CategoricalPalettes.defaultPalette).toHaveLength(10);
    expect(new Set(CategoricalPalettes.defaultPalette).size).toBe(10);
    expect(CategoricalPalettes.defaultPalette).not.toContain(
      CategoricalPalettes.defaultOtherColor,
    );
    expect(CategoricalPalettes.defaultPalette).not.toContain(
      CategoricalPalettes.defaultNoDataColor,
    );
    expect(CategoricalPalettes.defaultAutoClusterColor).toBe("#486581");
    expect(CategoricalPalettes.swatchColors).toHaveLength(15);
  });

  it("wraps palette indices modulo palette length", () => {
    expect(CategoricalPalettes.getColorAtIndex(0)).toBe("#0072b2");
    expect(CategoricalPalettes.getColorAtIndex(10)).toBe("#0072b2");
    expect(CategoricalPalettes.getColorAtIndex(11)).toBe("#e69f00");
  });

  it("builds at most 10 categories with blank labels and sequential palette colors", () => {
    const input = Array.from({ length: 12 }, (_, index) => {
      return { value: `Cat ${index + 1}` };
    });
    const categories =
      CategoricalPalettes.makeCategoriesFromDistinctValues(input);
    expect(categories).toHaveLength(10);
    expect(categories[0]).toEqual({
      value: "Cat 1",
      label: "",
      color: "#0072b2",
    });
    expect(categories[9]).toEqual({
      value: "Cat 10",
      label: "",
      color: "#882255",
    });
  });
});
