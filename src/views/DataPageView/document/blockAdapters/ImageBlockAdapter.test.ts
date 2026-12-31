// @vitest-environment happy-dom
import { Editor, getSchema } from "@tiptap/core";
import { expect, it } from "vitest";
import { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import { makeFullDataPage } from "$/models/DataPage/DataPageDocument/fixtures/makeFullDataPage";
import { createDataPageNodes } from "@/views/DataPageView/document/createDataPageNodes";
import { DataPageEditorAdapter } from "@/views/DataPageView/document/DataPageEditorAdapter/DataPageEditorAdapter";

it("round trips pictures as image nodes without editor-only attributes", () => {
  const page = DataPageDocument.makeEmpty();
  page.blocks = [
    { type: "image", id: "empty", picture: null, alt: "" },
    {
      type: "image",
      id: "url",
      picture: { url: "https://example.org/a.png" },
      alt: "A",
      width: 1500,
      height: 2000,
    },
  ];
  const schema = getSchema(createDataPageNodes());
  const node = schema.nodeFromJSON(DataPageEditorAdapter.toEditor(page));
  expect(node.firstChild?.type.name).toBe("image");
  expect(DataPageEditorAdapter.fromEditor(node.toJSON())).toEqual(page);
});

it("serializes the image as an empty figure and excludes editor-only stored fields", () => {
  const editor = new Editor({
    extensions: createDataPageNodes(),
    content: {
      type: "doc",
      content: [
        {
          type: "image",
          attrs: {
            id: "picture",
            picture: { url: "https://example.org/p.png" },
            alt: "A tree",
            pictureWidth: 1500,
            pictureHeight: 2000,
            copiedFrom: "other-page",
            isPictureLeftBehind: true,
          },
        },
      ],
    },
  });
  const container = document.createElement("div");
  container.innerHTML = editor.getHTML();
  const figure = container.querySelector("figure[data-page-image]");
  expect(figure?.children.length).toBe(0);
  expect(figure?.getAttribute("data-page-picture")).toBe(
    JSON.stringify({ url: "https://example.org/p.png" }),
  );
  expect(figure?.hasAttribute("data-page-ispictureleftbehind")).toBe(false);
  const parsed = new Editor({
    extensions: createDataPageNodes(),
    content: editor.getHTML(),
  });
  expect(parsed.getJSON().content?.[0]?.attrs).toMatchObject({
    id: "picture",
    picture: { url: "https://example.org/p.png" },
    alt: "A tree",
    pictureWidth: 1500,
    pictureHeight: 2000,
    copiedFrom: "other-page",
    isPictureLeftBehind: false,
  });
  const stored = DataPageEditorAdapter.fromEditor(parsed.getJSON());
  expect(stored.blocks[0]).toEqual({
    type: "image",
    id: "picture",
    picture: { url: "https://example.org/p.png" },
    alt: "A tree",
    width: 1500,
    height: 2000,
  });
  parsed.destroy();
  editor.destroy();
});

it("round trips pictures nested in a complete page", () => {
  const page = makeFullDataPage();
  page.blocks.push({
    type: "container",
    id: "picture-container",
    surface: "subtle",
    blocks: [
      {
        type: "image",
        id: "container-image",
        picture: { fileId: "file-one" },
        alt: "Container",
        caption: "Caption",
        width: 100,
        height: 200,
      },
      {
        type: "row",
        id: "picture-row",
        columns: [
          {
            id: "picture-column-one",
            width: 600,
            blocks: [
              {
                type: "image",
                id: "column-image",
                picture: { url: "https://example.org/nested.png" },
                alt: "Column",
              },
            ],
          },
          {
            id: "picture-column-two",
            width: 600,
            blocks: [
              {
                type: "container",
                id: "cell-container",
                surface: "warning",
                blocks: [
                  { type: "image", id: "cell-image", picture: null, alt: "" },
                ],
              },
            ],
          },
        ],
      },
    ],
  });
  const schema = getSchema(createDataPageNodes());
  const node = schema.nodeFromJSON(DataPageEditorAdapter.toEditor(page));
  const imageIds: string[] = [];
  node.descendants((child) => {
    if (child.type.name === "image") {
      imageIds.push(child.attrs.id);
    }
  });
  expect(imageIds).toEqual(
    expect.arrayContaining(["container-image", "column-image", "cell-image"]),
  );
  expect(DataPageEditorAdapter.fromEditor(node.toJSON())).toEqual(page);
});
