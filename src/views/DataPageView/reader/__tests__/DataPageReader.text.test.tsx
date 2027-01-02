import { prop } from "@avandar/utils";
import { expect, it, vi } from "vitest";
import { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import { makeFullDataPage } from "$/models/DataPage/DataPageDocument/fixtures/makeFullDataPage";
import { makeReaderDocument } from "$/models/DataPage/reader/makeReaderDocument/makeReaderDocument";
import { screen } from "@/test-utils";
import { READY_NUMBER, renderReader } from "./dataPageReader.testFixtures";
import { makeHeading, makeParagraph } from "./makeReaderBlocks.testUtils";

it("draws every readable block once with its id", () => {
  const page = makeFullDataPage({ gadget: READY_NUMBER });
  const { container } = renderReader({
    blocks: [],
    props: { document: page },
  });
  const expected = DataPageDocument.getBlocks(makeReaderDocument(page))
    .filter((block) => {
      return block.type !== "unknown";
    })
    .map(prop("id"));
  const drawn = [...container.querySelectorAll("[data-tile-id]")].map(
    (element) => {
      return element.getAttribute("data-tile-id");
    },
  );
  expect(drawn).toEqual(expect.arrayContaining(expected));
  expect(new Set(drawn).size).toBe(drawn.length);
});

it("starts block headings under the page title", () => {
  renderReader({
    blocks: [
      makeHeading({ level: 1, text: "Findings" }),
      makeHeading({ level: 2, text: "North", id: "north" }),
      makeHeading({ level: 3, text: "Visits", id: "visits" }),
      makeHeading({ level: 4, text: "Last week", id: "week" }),
    ],
  });
  expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(
    "Weekly update",
  );
  const names = ["Findings", "North", "Visits", "Last week"];
  names.forEach((name, index) => {
    expect(
      screen.getByRole("heading", { level: index + 2, name }),
    ).toHaveAttribute("data-heading", String(index + 1));
  });
});

it("keeps the space and tag of an empty heading out of the accessibility tree", () => {
  const { container } = renderReader({
    blocks: [makeHeading({ level: 2, text: "" })],
  });
  expect(container.querySelector('h3[data-tile-id="heading"]')).toHaveAttribute(
    "aria-hidden",
    "true",
  );
  expect(screen.queryByRole("heading", { level: 3 })).not.toBeInTheDocument();
});

it("names the article with its title when the title is visually hidden", () => {
  renderReader({
    blocks: [],
    props: {
      document: {
        ...DataPageDocument.makeEmpty(),
        header: { title: "Hidden title", hideTitle: true },
      },
    },
  });
  const article = screen.getByRole("article", { name: "Hidden title" });
  expect(article).toContainElement(
    screen.getByRole("heading", { level: 1, name: "Hidden title" }),
  );
});

it("supplies the title of an untitled page", () => {
  renderReader({
    blocks: [],
    props: { document: DataPageDocument.makeEmpty() },
  });
  expect(
    screen.getByRole("heading", { level: 1, name: "Untitled page" }),
  ).toBeVisible();
});

it("applies wide mode only to blocks directly on the page", () => {
  const { container } = renderReader({
    blocks: [
      { ...READY_NUMBER, id: "wide", wide: true },
      { ...READY_NUMBER, id: "plain" },
      {
        type: "row",
        id: "row",
        columns: [
          {
            id: "left",
            width: 600,
            blocks: [{ ...READY_NUMBER, id: "inside", wide: true }],
          },
          { id: "right", width: 600, blocks: [makeParagraph("Beside it")] },
        ],
      },
    ],
  });
  expect(container.querySelector('[data-tile-id="wide"]')).toHaveAttribute(
    "data-page-wide",
  );
  expect(container.querySelector('[data-tile-id="plain"]')).not.toHaveAttribute(
    "data-page-wide",
  );
  expect(
    container.querySelector('[data-tile-id="inside"]'),
  ).not.toHaveAttribute("data-page-wide");
});

it("sets the alignment read by shared paragraph and list styles", () => {
  renderReader({
    blocks: [
      { ...makeParagraph("Centered paragraph"), align: "center" },
      {
        type: "list",
        id: "list",
        align: "center",
        list: {
          ordered: false,
          items: [{ content: [{ type: "text", text: "Centered entry" }] }],
        },
      },
      makeParagraph("Unaligned paragraph", "unaligned"),
    ],
  });
  expect(screen.getByText("Centered paragraph")).toHaveAttribute(
    "data-page-align",
    '"center"',
  );
  expect(screen.getByRole("list")).toHaveAttribute(
    "data-page-align",
    '"center"',
  );
  expect(screen.getByText("Unaligned paragraph")).not.toHaveAttribute(
    "data-page-align",
  );
  expect(screen.getByText("Centered paragraph")).not.toHaveAttribute("dir");
});

it("nests every inline mark and preserves line breaks", () => {
  const { container } = renderReader({
    blocks: [
      makeParagraph([
        {
          type: "text",
          text: "Marked",
          marks: [
            { type: "bold" },
            { type: "italic" },
            { type: "underline" },
            { type: "strike" },
            { type: "code" },
          ],
        },
        { type: "hardBreak" },
        {
          type: "text",
          text: "Open",
          marks: [{ type: "link", attrs: { href: "https://example.org" } }],
        },
      ]),
    ],
  });
  expect(container.querySelector("strong em u s code")).toHaveTextContent(
    "Marked",
  );
  expect(container.querySelector("br")).toBeInTheDocument();
  const link = screen.getByRole("link", { name: "Open" });
  expect(link).toHaveAttribute("href", "https://example.org");
  expect(link).toHaveAttribute("target", "_blank");
  expect(link).toHaveAttribute("rel", "noopener noreferrer");
});

it("drops an unsafe link and keeps its text", () => {
  renderReader({
    blocks: [
      makeParagraph([
        {
          type: "text",
          text: "Open",
          marks: [{ type: "link", attrs: { href: "javascript:alert(1)" } }],
        },
      ]),
    ],
  });
  expect(screen.queryByRole("link")).not.toBeInTheDocument();
  expect(screen.getByText("Open")).toBeVisible();
});

it("draws a three-level list with its numbering and paragraph entries", () => {
  const _entry = (text: string) => {
    return { content: makeParagraph(text).content };
  };
  const { container } = renderReader({
    blocks: [
      {
        type: "list",
        id: "list",
        list: {
          ordered: true,
          start: 7,
          items: [
            {
              ..._entry("First"),
              lists: [
                {
                  ordered: false,
                  items: [
                    {
                      ..._entry("Second"),
                      lists: [
                        { ordered: true, start: 3, items: [_entry("Third")] },
                      ],
                    },
                  ],
                },
              ],
            },
          ],
        },
      },
    ],
  });
  expect(container.querySelector('ol[start="7"] > li > p')).toHaveTextContent(
    "First",
  );
  expect(container.querySelector("ol > li > ul > li > p")).toHaveTextContent(
    "Second",
  );
  expect(
    container.querySelector('ol > li > ul > li > ol[start="3"] > li > p'),
  ).toHaveTextContent("Third");
});

it("uses the shared quote, code and divider structure and explicit spacing", () => {
  const { container } = renderReader({
    blocks: [
      {
        type: "quote",
        id: "quote",
        content: makeParagraph("We agree").content,
        cite: "Minutes",
        spaceAbove: 20,
      },
      { type: "code", id: "code", code: "SELECT 1;\nSELECT 2;" },
      { type: "divider", id: "divider" },
    ],
  });
  const quote = container.querySelector<HTMLElement>("blockquote");
  expect(quote).toHaveTextContent("We agree");
  expect(quote).toHaveAttribute("data-cite", "Minutes");
  expect(quote?.style.getPropertyValue("--block-space-above")).toBe("20px");
  expect(container.querySelector("pre code")?.textContent).toBe(
    "SELECT 1;\nSELECT 2;",
  );
  expect(screen.getByRole("separator")).toHaveAttribute(
    "data-tile-id",
    "divider",
  );
});

it("keeps the final empty line of code visible without changing its text", () => {
  const { container } = renderReader({
    blocks: [
      { type: "code", id: "with-newline", code: "SELECT 1;\n" },
      { type: "code", id: "without-newline", code: "SELECT 2;" },
    ],
  });
  const withNewline = container.querySelector(
    '[data-tile-id="with-newline"] code',
  );
  const withoutNewline = container.querySelector(
    '[data-tile-id="without-newline"] code',
  );
  expect(withNewline?.textContent).toBe("SELECT 1;\n");
  expect(withNewline?.querySelector('br[aria-hidden="true"]')).not.toBeNull();
  expect(withoutNewline?.querySelector("br")).toBeNull();
});

await vi.hoisted(async () => {
  await import("./dataPageReader.testFixtures");
});
