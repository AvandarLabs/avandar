import { Editor } from "@tiptap/core";
import { redo, undo } from "@tiptap/pm/history";
import { expect, it } from "vitest";
import { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import { createDataPageNodes } from "@/views/DataPageView/document/createDataPageNodes";
import { DataPageEditorAdapter } from "@/views/DataPageView/document/DataPageEditorAdapter/DataPageEditorAdapter";
import { DataPageUpkeep } from "@/views/DataPageView/editor/DataPageUpkeep/DataPageUpkeep";
import { createPictureUploads } from "@/views/DataPageView/pictures/PictureUploads/PictureUploads";
import { DataPageTemplates } from "@/views/DataPageView/templates/DataPageTemplates";
import { applyTemplate } from "./applyTemplate";

it("preserves filled header and style and undoes the page and type together", () => {
  const original = {
    ...DataPageDocument.makeEmpty(),
    header: {
      title: "Title",
      subtitle: "Subtitle",
      logo: { picture: { fileId: "file" }, alt: "Logo" },
    },
  };
  const editor = new Editor({
    extensions: [...createDataPageNodes(), DataPageUpkeep],
    content: DataPageEditorAdapter.toEditor(original),
  });
  const before = editor.getJSON();
  applyTemplate(editor, {
    template: DataPageTemplates[2]!,
    translate: ({ message }) => {
      return message ?? "";
    },
  });
  const after = editor.getJSON();
  expect(after.attrs?.header).toMatchObject(original.header);
  expect(after.attrs?.style.width).toBe("narrow");
  expect(after.attrs?.pageType).toBe("article");
  expect(undo(editor.state, editor.view.dispatch)).toBe(true);
  expect(editor.getJSON()).toEqual(before);
  expect(redo(editor.state, editor.view.dispatch)).toBe(true);
  expect(editor.getJSON()).toEqual(after);
  editor.destroy();
});

it("keeps a pending logo when applying a template without one", () => {
  const original = {
    ...DataPageDocument.makeEmpty(),
    header: { title: "Title", logo: { picture: null, alt: "" } },
  };
  const editor = new Editor({
    extensions: [...createDataPageNodes(), DataPageUpkeep],
    content: DataPageEditorAdapter.toEditor(original),
  });
  editor.storage.pictureFiles = {
    uploads: {
      ...createPictureUploads(),
      get: () => {
        return { status: "working", previewAddress: "blob:preview" };
      },
    },
    dataPageId: undefined,
    expectedAccountId: undefined,
    pendingAdditions: new Set(),
  };
  applyTemplate(editor, {
    template: DataPageTemplates[2]!,
    translate: ({ message }) => {
      return message ?? "";
    },
  });
  expect(editor.getJSON().attrs?.header.logo).toEqual(original.header.logo);
  editor.destroy();
});

it("preserves all filled fields, theme, typography, filters and links across undo and redo", () => {
  const empty = DataPageDocument.makeEmpty();
  const original: DataPageDocument.T = {
    ...empty,
    header: {
      title: "Title",
      hideTitle: true,
      subtitle: "Subtitle",
      author: "Author",
      date: "2026-04-01",
      cover: { picture: { fileId: "cover" }, alt: "Cover" },
      logo: { picture: { fileId: "logo" }, alt: "Logo" },
    },
    style: {
      ...empty.style,
      width: "full",
      theme: "ocean",
      typography: "serif",
    },
    filters: [
      {
        id: "filter",
        label: "Filter",
        mode: "contains",
        default: "a",
        targets: [{ datasetId: "dataset", columnName: "name" }],
      },
    ],
    fieldLinks: [
      { id: "link", fields: [{ datasetId: "dataset", columnName: "name" }] },
    ],
  };
  const json = DataPageEditorAdapter.toEditor(original);
  const editor = new Editor({
    extensions: [...createDataPageNodes(), DataPageUpkeep],
    content: { ...json, attrs: { ...json.attrs, pageType: "dashboard" } },
  });
  const before = editor.getJSON();
  const template = DataPageTemplates[2]!;
  const templateDocument = template.makeDocument(({ message }) => {
    return message ?? "";
  });
  applyTemplate(editor, {
    template: {
      ...template,
      makeDocument: () => {
        return templateDocument;
      },
    },
    translate: ({ message }) => {
      return message ?? "";
    },
  });
  const after = editor.getJSON();
  expect(DataPageEditorAdapter.fromEditor(after)).toEqual({
    ...templateDocument,
    header: original.header,
    style: { ...original.style, width: "narrow" },
    filters: original.filters,
    fieldLinks: original.fieldLinks,
  });
  expect(after.attrs?.pageType).toBe("article");
  expect(undo(editor.state, editor.view.dispatch)).toBe(true);
  expect(editor.getJSON()).toEqual(before);
  expect(redo(editor.state, editor.view.dispatch)).toBe(true);
  expect(editor.getJSON()).toEqual(after);
  editor.destroy();
});
