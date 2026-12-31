// @vitest-environment happy-dom
/** Checks picture provenance across the editor clipboard and saved pages. */
import { Editor } from "@tiptap/core";
import { Fragment, Slice } from "@tiptap/pm/model";
import { expect, it } from "vitest";
import { createDataPageNodes } from "@/views/DataPageView/document/createDataPageNodes";
import { DataPageEditorAdapter } from "@/views/DataPageView/document/DataPageEditorAdapter/DataPageEditorAdapter";
import { BlockGuards } from "@/views/DataPageView/editor/BlockGuards/BlockGuards";
import { cleanPastedHtml } from "@/views/DataPageView/editor/cleanPastedHtml/cleanPastedHtml";
import { DataPageUpkeep } from "@/views/DataPageView/editor/DataPageUpkeep/DataPageUpkeep";
import { PictureFilesExtension } from "../PictureFilesExtension";
import { pasteFiles } from "./PictureFilesExtension.fixtures";
import type { DataPage } from "$/models/DataPage/DataPage";

it("clears a foreign stored picture while preserving its description", () => {
  const editor = new Editor({
    element: document.createElement("div"),
    extensions: [...createDataPageNodes(), PictureFilesExtension],
  });
  editor.storage.pictureFiles.dataPageId = "destination" as DataPage.Id;
  const image = editor.schema.nodes.image!.create({
    id: "pic",
    picture: { fileId: "file" },
    alt: "Description",
    caption: "Caption",
    copiedFrom: "source",
  });
  const slice = new Slice(Fragment.from(image), 0, 0);
  let result = slice;
  editor.view.someProp("transformPasted", (transform) => {
    result = transform(result, editor.view, false);
  });
  expect(result.content.firstChild?.attrs).toMatchObject({
    picture: null,
    alt: "Description",
    caption: "Caption",
    copiedFrom: null,
    isPictureLeftBehind: true,
  });
  editor.destroy();
});

it("preserves same-page files and web pictures and clears copied left-behind state", () => {
  const editor = new Editor({
    element: document.createElement("div"),
    extensions: [...createDataPageNodes(), PictureFilesExtension],
  });
  editor.storage.pictureFiles.dataPageId = "page" as DataPage.Id;
  const node = editor.schema.nodes.image!;
  const images = [
    node.create({
      id: "same",
      picture: { fileId: "file" },
      copiedFrom: "page",
    }),
    node.create({
      id: "web",
      picture: { url: "https://example.com/a.png" },
      copiedFrom: "other",
    }),
    node.create({
      id: "empty",
      picture: null,
      copiedFrom: "other",
      isPictureLeftBehind: true,
    }),
  ];
  let slice = new Slice(Fragment.from(images), 0, 0);
  editor.view.someProp("transformPasted", (transform) => {
    slice = transform(slice, editor.view, false);
  });
  expect(slice.content.child(0).attrs.picture).toEqual({ fileId: "file" });
  expect(slice.content.child(1).attrs.picture).toEqual({
    url: "https://example.com/a.png",
  });
  expect(slice.content.child(2).attrs).toMatchObject({
    picture: null,
    isPictureLeftBehind: false,
    copiedFrom: null,
  });
  editor.destroy();
});

it("transforms foreign pictures inside rows and callouts", () => {
  const editor = new Editor({
    element: document.createElement("div"),
    extensions: [...createDataPageNodes(), PictureFilesExtension],
  });
  editor.storage.pictureFiles.dataPageId = "destination" as DataPage.Id;
  const schema = editor.schema;
  const image = schema.nodes.image!.create({
    id: "picture",
    picture: { fileId: "file" },
    copiedFrom: "source",
    alt: "chart",
  });
  const callout = schema.nodes.cellContainer!.create(null, image);
  const column = schema.nodes.column!.create({ width: 600 }, callout);
  const row = schema.nodes.row!.create(null, column);
  let slice = new Slice(Fragment.from(row), 0, 0);
  editor.view.someProp("transformPasted", (transform) => {
    slice = transform(slice, editor.view, false);
  });
  expect(
    slice.content.firstChild?.firstChild?.firstChild?.firstChild?.attrs,
  ).toMatchObject({ picture: null, isPictureLeftBehind: true, alt: "chart" });
  editor.destroy();
});

it("puts the source page on copied pictures and removes a left-behind reason on a subsequent copy", () => {
  const editor = new Editor({
    element: document.createElement("div"),
    extensions: [...createDataPageNodes(), PictureFilesExtension],
  });
  editor.storage.pictureFiles.dataPageId = "page" as DataPage.Id;
  const image = editor.schema.nodes.image!.create({
    id: "image",
    picture: null,
    isPictureLeftBehind: true,
  });
  let slice = new Slice(Fragment.from(image), 0, 0);
  editor.view.someProp("transformCopied", (transform) => {
    slice = transform(slice, editor.view);
  });
  expect(slice.content.firstChild?.attrs).toMatchObject({
    copiedFrom: "page",
    isPictureLeftBehind: false,
  });
  editor.destroy();
});

it("serializes clipboard provenance for real paste and leaves it out of stored pages", () => {
  const source = new Editor({
    element: document.createElement("div"),
    extensions: [
      ...createDataPageNodes(),
      PictureFilesExtension,
      DataPageUpkeep,
    ],
    content: {
      type: "doc",
      content: [
        {
          type: "row",
          attrs: { id: "row" },
          content: [
            {
              type: "column",
              attrs: { width: 600 },
              content: [
                {
                  type: "cellContainer",
                  attrs: { id: "box" },
                  content: [
                    {
                      type: "image",
                      attrs: {
                        id: "photo",
                        picture: { fileId: "file" },
                        alt: "Description",
                        caption: "Caption",
                      },
                    },
                  ],
                },
              ],
            },
            {
              type: "column",
              attrs: { width: 600 },
              content: [
                {
                  type: "image",
                  attrs: {
                    id: "web",
                    picture: { url: "https://example.com/p.png" },
                    alt: "",
                  },
                },
              ],
            },
          ],
        },
      ],
    },
  });
  source.storage.pictureFiles.dataPageId = "source" as DataPage.Id;
  source.commands.setNodeSelection(0);
  const { dom } = source.view.serializeForClipboard(
    source.state.selection.content(),
  );
  const html = dom.innerHTML;
  expect(
    dom.querySelector("figure")?.getAttribute("data-page-copiedfrom"),
  ).toBe('"source"');
  ["source", "destination"].forEach((id) => {
    const target = new Editor({
      element: document.createElement("div"),
      extensions: [
        ...createDataPageNodes(),
        PictureFilesExtension,
        DataPageUpkeep,
        BlockGuards,
      ],
      editorProps: { transformPastedHTML: cleanPastedHtml },
    });
    target.storage.pictureFiles.dataPageId = id as DataPage.Id;
    pasteFiles({ editor: target, files: [], html });
    const pictures = target.$nodes("image")!.map((node) => {
      return node.node.attrs;
    });
    const isForeign = id !== "source";
    expect(pictures[0]).toMatchObject({
      picture: isForeign ? null : { fileId: "file" },
      alt: "Description",
      caption: "Caption",
      copiedFrom: null,
      isPictureLeftBehind: isForeign,
    });
    expect(pictures[1]).toMatchObject({
      picture: { url: "https://example.com/p.png" },
      copiedFrom: null,
      isPictureLeftBehind: false,
    });
    const stored = JSON.stringify(
      DataPageEditorAdapter.fromEditor(target.getJSON()),
    );
    expect(stored).not.toMatch(
      /copiedFrom|isPictureLeftBehind|pictureUploadToken/,
    );
    target.destroy();
  });
  source.destroy();
});
