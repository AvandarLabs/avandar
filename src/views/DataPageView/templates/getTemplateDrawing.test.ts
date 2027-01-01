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

it("uses asymmetric shares with aligned tops", async () => {
  const { DataPageDocument } = await import("$/models/DataPage/DataPageDocument/DataPageDocument");
  const { templateBlocks } = await import("./templateBlocks");
  const page = DataPageDocument.makeEmpty();
  page.blocks = [templateBlocks.row([{ parts: 8, blocks: [templateBlocks.picture()] }, { parts: 4, blocks: [templateBlocks.picture()] }])];
  const [, left, right] = getTemplateDrawing(page);
  expect(left!.y).toBe(right!.y);
  expect(left!.width).toBeCloseTo(right!.width * 2);
  expect(right!.x).toBeCloseTo(left!.x + left!.width + 4);
});

it("draws every short block and clips or omits blocks at the bottom", async () => {
  const { DataPageDocument } = await import("$/models/DataPage/DataPageDocument/DataPageDocument");
  const { templateBlocks } = await import("./templateBlocks");
  const page = DataPageDocument.makeEmpty();
  page.blocks = [templateBlocks.heading("A"), templateBlocks.spot("B"), templateBlocks.picture()];
  expect(getTemplateDrawing(page)).toHaveLength(5);
  page.blocks = [templateBlocks.gadget("chart", { height: 600 }), templateBlocks.picture()];
  const clipped = getTemplateDrawing(page);
  expect(clipped.at(-1)!.y + clipped.at(-1)!.height).toBeCloseTo(96);
  expect(clipped.every(({ y }) => y < 96)).toBe(true);
  page.blocks = [templateBlocks.gadget("chart", { height: 900 }), templateBlocks.picture()];
  expect(getTemplateDrawing(page).filter(({ tone }) => tone === "picture")).toHaveLength(0);
});
