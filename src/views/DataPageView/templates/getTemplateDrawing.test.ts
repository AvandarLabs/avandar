import { describe, expect, it } from "vitest";
import { DataPageTemplates } from "./DataPageTemplates";
import { getTemplateDrawing } from "./getTemplateDrawing";

describe("getTemplateDrawing", () => {
  it("keeps all shapes within the drawing", () => {
    DataPageTemplates.forEach((template) => {
      const shapes = getTemplateDrawing(template.makeDocument(({ message }) => message ?? ""));
      shapes.forEach(({ x, y, width, height }) => {
        expect(x).toBeGreaterThanOrEqual(0);
        expect(y).toBeGreaterThanOrEqual(0);
        expect(x + width).toBeLessThanOrEqual(150);
        expect(y + height).toBeLessThanOrEqual(96);
      });
    });
  });
  it("draws dashboard columns side by side and article with wider margins", () => {
    const dashboard = getTemplateDrawing(DataPageTemplates[1]!.makeDocument(() => ""));
    const article = getTemplateDrawing(DataPageTemplates[2]!.makeDocument(() => ""));
    const numbers = dashboard.filter(({ tone }) => tone === "data");
    expect(numbers[1]!.x).toBeGreaterThan(numbers[0]!.x);
    expect(article[0]!.x).toBeGreaterThan(dashboard[0]!.x);
  });
});
