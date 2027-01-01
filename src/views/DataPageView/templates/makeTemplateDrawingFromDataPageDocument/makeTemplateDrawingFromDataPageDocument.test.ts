import { describe, expect, it } from "vitest";
import { DataPageTemplates } from "../DataPageTemplates/DataPageTemplates";
import { makeTemplateDrawingFromDataPageDocument } from "./makeTemplateDrawingFromDataPageDocument";

describe("makeTemplateDrawingFromDataPageDocument", () => {
  it("keeps all shapes within the drawing", () => {
    DataPageTemplates.forEach((template) => {
      const shapes = makeTemplateDrawingFromDataPageDocument(
        template.makeDocument(({ message }) => {
          return message ?? "";
        }),
      );
      shapes.forEach(({ x, y, width, height }) => {
        expect(x).toBeGreaterThanOrEqual(0);
        expect(y).toBeGreaterThanOrEqual(0);
        expect(x + width).toBeLessThanOrEqual(150);
        expect(y + height).toBeLessThanOrEqual(96);
      });
    });
  });
  it("draws dashboard columns side by side and article with wider margins", () => {
    const dashboard = makeTemplateDrawingFromDataPageDocument(
      DataPageTemplates[1]!.makeDocument(() => {
        return "";
      }),
    );
    const article = makeTemplateDrawingFromDataPageDocument(
      DataPageTemplates[2]!.makeDocument(() => {
        return "";
      }),
    );
    const numbers = dashboard.filter(({ tone }) => {
      return tone === "data";
    });
    expect(numbers[1]!.x).toBeGreaterThan(numbers[0]!.x);
    const title = article.find(({ tone }) => {
      return tone === "words";
    });
    expect(title!.x).toBeGreaterThan(dashboard[0]!.x);
  });
});

it("draws the Article cover and wide chart beyond the narrow text column", () => {
  const template = DataPageTemplates.find(({ type }) => {
    return type === "article";
  })!;
  const shapes = makeTemplateDrawingFromDataPageDocument(
    template.makeDocument(() => {
      return "";
    }),
  );
  expect(
    shapes.find(({ tone }) => {
      return tone === "picture";
    }),
  ).toMatchObject({
    x: 20,
    width: 110,
  });
  expect(
    shapes.find(({ tone }) => {
      return tone === "data";
    }),
  ).toMatchObject({
    x: 20,
    width: 110,
  });
  expect(
    shapes
      .filter(({ tone }) => {
        return tone === "words";
      })
      .map(({ x }) => {
        return x;
      }),
  ).toEqual([34, 34, 34, 34, 34]);
});

it("widens a top-level picture while keeping a wide picture in its own row column", async () => {
  const { DataPageDocument } =
    await import("$/models/DataPage/DataPageDocument/DataPageDocument");
  const { templateBlocks } = await import("../templateBlocks");
  const page = DataPageDocument.makeEmpty();
  page.style.width = "narrow";
  page.blocks = [
    { ...templateBlocks.picture(), wide: true },
    templateBlocks.row([
      { parts: 6, blocks: [{ ...templateBlocks.picture(), wide: true }] },
      { parts: 6, blocks: [templateBlocks.picture()] },
    ]),
  ];
  const drawing = makeTemplateDrawingFromDataPageDocument(page);
  const pictures = drawing.filter(({ tone }) => {
    return tone === "picture";
  });
  expect(
    pictures.map(({ x, width }) => {
      return { x, width };
    }),
  ).toEqual([
    { x: 20, width: 110 },
    { x: 34, width: 39 },
    { x: 77, width: 39 },
  ]);
});

it("uses asymmetric shares with aligned tops", async () => {
  const { DataPageDocument } =
    await import("$/models/DataPage/DataPageDocument/DataPageDocument");
  const { templateBlocks } = await import("../templateBlocks");
  const page = DataPageDocument.makeEmpty();
  page.blocks = [
    templateBlocks.row([
      { parts: 8, blocks: [templateBlocks.picture()] },
      { parts: 4, blocks: [templateBlocks.picture()] },
    ]),
  ];
  const [, left, right] = makeTemplateDrawingFromDataPageDocument(page);
  expect(left!.y).toBe(right!.y);
  expect(left!.width).toBeCloseTo(right!.width * 2);
  expect(right!.x).toBeCloseTo(left!.x + left!.width + 4);
});

it("draws every short block and clips or omits blocks at the bottom", async () => {
  const { DataPageDocument } =
    await import("$/models/DataPage/DataPageDocument/DataPageDocument");
  const { templateBlocks } = await import("../templateBlocks");
  const page = DataPageDocument.makeEmpty();
  page.blocks = [
    templateBlocks.heading("A"),
    templateBlocks.spot("B"),
    templateBlocks.picture(),
  ];
  expect(makeTemplateDrawingFromDataPageDocument(page)).toHaveLength(5);
  page.blocks = [
    templateBlocks.gadget("chart", { height: 600 }),
    templateBlocks.picture(),
  ];
  const clipped = makeTemplateDrawingFromDataPageDocument(page);
  expect(clipped.at(-1)!.y + clipped.at(-1)!.height).toBeCloseTo(96);
  expect(
    clipped.every(({ y }) => {
      return y < 96;
    }),
  ).toBe(true);
  page.blocks = [
    templateBlocks.gadget("chart", { height: 900 }),
    templateBlocks.picture(),
  ];
  expect(
    makeTemplateDrawingFromDataPageDocument(page).filter(({ tone }) => {
      return tone === "picture";
    }),
  ).toHaveLength(0);
});
