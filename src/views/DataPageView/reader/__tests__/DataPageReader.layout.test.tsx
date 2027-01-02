import { prop } from "@avandar/utils";
import { expect, it, vi } from "vitest";
import { DATA_PAGE_CONTAINER_SURFACES } from "$/models/DataPage/DataPageDocument/DataPageDocument.constants";
import { screen } from "@/test-utils";
import canvasClasses from "../../blocks/CanvasBlock.module.css";
import rowClasses from "../../blocks/RowBlock.module.css";
import { READY_NUMBER, renderReader } from "./dataPageReader.testFixtures";
import { makeBox, makeParagraph } from "./makeReaderBlocks.testUtils";

it("keeps shared row and box stacks around their blocks", () => {
  const { container } = renderReader({
    blocks: [
      {
        type: "row",
        id: "row",
        columns: [
          { id: "left", width: 600, blocks: [READY_NUMBER] },
          { id: "right", width: 600, blocks: [makeParagraph("Beside it")] },
        ],
      },
      makeBox({
        id: "box",
        surface: "info",
        title: "Note",
        maxWidth: "narrow",
        blocks: [makeParagraph("In a box", "inside")],
      }),
    ],
  });
  const stack = container.querySelector(
    '[data-tile-id="left"]',
  )?.firstElementChild;
  expect(stack).toHaveClass(rowClasses.rowBlockStack!);
  expect(stack?.children).toHaveLength(1);
  expect(stack?.firstElementChild).toHaveAttribute(
    "data-page-gadget",
    "number",
  );
  const box = container.querySelector('[data-tile-id="box"]')!;
  expect(box).toHaveAttribute("data-surface", "info");
  expect(box).toHaveAttribute("data-max-width", "narrow");
  expect([...box.children].map(prop("textContent"))).toEqual([
    "Note",
    "In a box",
  ]);
  expect(box.lastElementChild).toHaveClass(rowClasses.rowBlockStack!);
});

it("keeps a box title outside prose paragraph direction rules", () => {
  renderReader({
    blocks: [
      makeBox({
        id: "box-title",
        surface: "none",
        title: "By place",
        blocks: [makeParagraph("Content")],
      }),
    ],
  });
  const title = screen.getByText("By place");
  expect(title.tagName).toBe("DIV");
  expect(title.matches("p, blockquote, [data-heading]")).toBe(false);
});

it.each(DATA_PAGE_CONTAINER_SURFACES)(
  "draws a %s box without a title",
  (surface) => {
    const { container } = renderReader({
      blocks: [
        makeBox({ id: "box", surface, blocks: [makeParagraph("In a box")] }),
      ],
    });
    const box = container.querySelector('[data-tile-id="box"]');
    expect(box).toHaveAttribute("data-surface", surface);
    expect(box?.children).toHaveLength(1);
    expect(box?.firstElementChild).toHaveTextContent("In a box");
  },
);

it("pairs numbers across a blank-only column when the row stacks", () => {
  const { container } = renderReader({
    blocks: [
      {
        type: "row",
        id: "row",
        columns: [
          { id: "first", width: 400, blocks: [READY_NUMBER] },
          { id: "blank", width: 400, blocks: [makeParagraph("")] },
          {
            id: "last",
            width: 400,
            blocks: [{ ...READY_NUMBER, id: "last-number" }],
          },
        ],
      },
    ],
  });
  const blank = container.querySelector<HTMLElement>('[data-tile-id="blank"]');
  expect(blank).toHaveAttribute("data-blank");
  expect(blank?.style.getPropertyValue("--column-width")).toBe("400");
  const first = container.querySelector('[data-tile-id="number"]');
  const last = container.querySelector('[data-tile-id="last-number"]');
  expect(first).toHaveAttribute("data-number-place", "start");
  expect(last).toHaveAttribute("data-number-place", "end");
  expect(first).toHaveAttribute("data-first-line");
  expect(last).toHaveAttribute("data-first-line");
});

it.each([
  ["cleared list", { ordered: false, items: [{ content: [] }] }, true],
  [
    "empty nested list",
    {
      ordered: false,
      items: [
        { content: [], lists: [{ ordered: false, items: [{ content: [] }] }] },
      ],
    },
    true,
  ],
  [
    "nested list with text",
    {
      ordered: false,
      items: [
        {
          content: [],
          lists: [
            {
              ordered: false,
              items: [{ content: [{ type: "text" as const, text: "Here" }] }],
            },
          ],
        },
      ],
    },
    false,
  ],
])("handles %s between numbers", (_name, list, isBlank) => {
  const { container } = renderReader({
    blocks: [
      {
        type: "row",
        id: "row",
        columns: [
          { id: "first", width: 400, blocks: [READY_NUMBER] },
          {
            id: "middle",
            width: 400,
            blocks: [{ type: "list", id: "list", list }],
          },
          {
            id: "last",
            width: 400,
            blocks: [{ ...READY_NUMBER, id: "last-number" }],
          },
        ],
      },
    ],
  });
  const middle = container.querySelector('[data-tile-id="middle"]');
  expect(middle?.hasAttribute("data-blank")).toBe(isBlank);
  expect(container.querySelector('[data-tile-id="number"]')).toHaveAttribute(
    "data-number-place",
    isBlank ? "start" : "alone",
  );
});

it("keeps a divider column visible", () => {
  const { container } = renderReader({
    blocks: [
      {
        type: "row",
        id: "row",
        columns: [
          {
            id: "divider-column",
            width: 1200,
            blocks: [{ type: "divider", id: "divider" }],
          },
        ],
      },
    ],
  });
  expect(
    container.querySelector('[data-tile-id="divider-column"]'),
  ).not.toHaveAttribute("data-blank");
});

it("lets text in the row interrupt a pair of numbers", () => {
  const { container } = renderReader({
    blocks: [
      {
        type: "row",
        id: "row",
        columns: [
          {
            id: "first",
            width: 600,
            blocks: [READY_NUMBER, makeParagraph("Interlude")],
          },
          {
            id: "last",
            width: 600,
            blocks: [{ ...READY_NUMBER, id: "last-number" }],
          },
        ],
      },
    ],
  });
  const numbers = container.querySelectorAll('[data-page-gadget="number"]');
  expect(numbers[0]).toHaveAttribute("data-number-place", "alone");
  expect(numbers[0]).toHaveAttribute("data-first-line");
  expect(numbers[1]).toHaveAttribute("data-number-place", "alone");
  expect(numbers[1]).not.toHaveAttribute("data-first-line");
});

it("orders canvas items spatially and keeps their saved stacking order", () => {
  const { container } = renderReader({
    blocks: [
      {
        type: "canvas",
        id: "canvas",
        height: 480,
        items: [
          {
            id: "low",
            x: 0,
            y: 300,
            width: 600,
            height: 100,
            blocks: [makeParagraph("Second", "second")],
          },
          {
            id: "high",
            x: 600,
            y: 40,
            width: 400,
            height: 300,
            blocks: [makeParagraph("First", "first")],
          },
        ],
      },
    ],
  });
  expect(screen.getAllByText(/First|Second/).map(prop("textContent"))).toEqual([
    "First",
    "Second",
  ]);
  const canvas = container.querySelector<HTMLElement>(
    '[data-tile-id="canvas"]',
  )!;
  expect(canvas).toHaveClass(canvasClasses.canvas!);
  expect(canvas.style.getPropertyValue("--block-height")).toBe("480px");
  expect(canvas.firstElementChild).toHaveClass(canvasClasses.items!);
  const [high, low] = [...canvas.firstElementChild!.children] as HTMLElement[];
  expect(high).not.toHaveAttribute("data-lone-drawing");
  expect(high?.firstElementChild).toHaveClass(canvasClasses.content!);
  expect(high?.style.getPropertyValue("--canvas-item-x")).toBe("600");
  expect(high?.style.getPropertyValue("--canvas-item-y")).toBe("40px");
  expect(high?.style.getPropertyValue("--canvas-item-width")).toBe("400");
  expect(high?.style.getPropertyValue("--canvas-item-height")).toBe("300px");
  expect(high?.style.zIndex).toBe("1");
  expect(low?.style.zIndex).toBe("0");
});

it("marks gadgets and pictures that fill an entire canvas item", () => {
  const { container } = renderReader({
    blocks: [
      {
        type: "canvas",
        id: "canvas",
        height: 480,
        items: [
          {
            id: "gadget",
            x: 0,
            y: 0,
            width: 600,
            height: 300,
            blocks: [READY_NUMBER],
          },
          {
            id: "picture",
            x: 600,
            y: 40,
            width: 400,
            height: 200,
            blocks: [
              {
                type: "image",
                id: "image",
                picture: { fileId: "gone" },
                alt: "Trees",
              },
            ],
          },
        ],
      },
    ],
  });
  expect(container.querySelector('[data-tile-id="gadget"]')).toHaveAttribute(
    "data-lone-drawing",
  );
  expect(container.querySelector('[data-tile-id="picture"]')).toHaveAttribute(
    "data-lone-drawing",
  );
});

it.each(["", "A clinic"])(
  "shows accessible fallback text for an unavailable picture with description %j",
  async (alt) => {
    renderReader({
      blocks: [
        { type: "image", id: "picture", picture: { fileId: "gone" }, alt },
      ],
    });
    expect(
      await screen.findByRole("img", {
        name: alt || "Picture without a description",
      }),
    ).toBeVisible();
  },
);

it("sets heights for gadgets with their own size and those using the usual height", async () => {
  const { container } = renderReader({
    blocks: [
      { ...READY_NUMBER, id: "custom", height: 275 },
      { ...READY_NUMBER, id: "usual" },
    ],
  });
  const custom = container.querySelector<HTMLElement>(
    '[data-tile-id="custom"]',
  );
  const usual = container.querySelector<HTMLElement>('[data-tile-id="usual"]');
  expect(custom?.style.getPropertyValue("--block-height")).toBe("275px");
  expect(usual?.style.getPropertyValue("--block-height")).toBe("");
  expect(usual?.style.getPropertyValue("--usual-height")).toMatch(/^\d+px$/);
  expect(await screen.findAllByText("42")).toHaveLength(2);
});

await vi.hoisted(async () => {
  await import("./dataPageReader.testFixtures");
});
