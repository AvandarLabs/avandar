import { Editor } from "@tiptap/core";
import { redo, undo } from "@tiptap/pm/history";
import { expect, it } from "vitest";
import { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import { createDataPageNodes } from "@/views/DataPageView/document/createDataPageNodes";
import { DataPageEditorAdapter } from "@/views/DataPageView/document/DataPageEditorAdapter/DataPageEditorAdapter";
import { DataPageUpkeep } from "@/views/DataPageView/editor/DataPageUpkeep/DataPageUpkeep";
import { DataPageTemplates } from "@/views/DataPageView/templates/DataPageTemplates";
import { applyTemplate } from "./applyTemplate";

it("preserves filled header and style and undoes the page and type together", () => {
  const original = { ...DataPageDocument.makeEmpty(), header: { title: "Title", subtitle: "Subtitle", logo: { picture: { fileId: "file" }, alt: "Logo" } } };
  const editor = new Editor({ extensions: [...createDataPageNodes(), DataPageUpkeep], content: DataPageEditorAdapter.toEditor(original) });
  const before = editor.getJSON();
  applyTemplate(editor, { template: DataPageTemplates[2]!, translate: ({ message }) => message ?? "" });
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
  const original = { ...DataPageDocument.makeEmpty(), header: { title: "Title", logo: { picture: null, alt: "" } } };
  const editor = new Editor({ extensions: [...createDataPageNodes(), DataPageUpkeep], content: DataPageEditorAdapter.toEditor(original) });
  editor.storage.pictureFiles = { uploads: { get: () => ({ status: "working" }) } };
  applyTemplate(editor, { template: DataPageTemplates[2]!, translate: ({ message }) => message ?? "" });
  expect(editor.getJSON().attrs?.header.logo).toEqual(original.header.logo);
  editor.destroy();
});
