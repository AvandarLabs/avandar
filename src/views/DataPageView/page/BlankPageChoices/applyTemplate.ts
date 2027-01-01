import { getDataPageAttribute } from "@/views/DataPageView/editor/dataPageAttributes";
import { replaceDataPage } from "@/views/DataPageView/editor/replaceDataPage/replaceDataPage";
import { hasHeaderPictureUpload } from "@/views/DataPageView/pictures/HeaderPicture/useHeaderPicture";
import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import type { DataPageTemplate } from "@/views/DataPageView/templates/DataPageTemplates";
import type { MessageDescriptor } from "@lingui/core";
import type { Editor } from "@tiptap/core";

/** Starts an empty page from a template, as one undo step. */
export function applyTemplate(
  editor: Editor,
  options: {
    template: DataPageTemplate;
    translate: (message: MessageDescriptor) => string;
  },
): void {
  const { template, translate } = options;
  const document = template.makeDocument(translate);
  const header = getDataPageAttribute(editor.state, "header");
  const style = getDataPageAttribute(editor.state, "style");
  const filled: Partial<DataPageDocument.Header> = {
    title: header.title,
    hideTitle: header.hideTitle,
  };
  if (header.subtitle?.trim()) {
    filled.subtitle = header.subtitle;
  }
  const author = header.author?.trim() ? header.author : "";
  const date = header.date?.trim() ? header.date : "";
  if (author || date) {
    filled.author = author;
    filled.date = date;
  }
  (["cover", "logo"] as const).forEach((part) => {
    if (
      header[part] &&
      (header[part].picture !== null ||
        header[part].alt.trim() !== "" ||
        hasHeaderPictureUpload(editor, part))
    ) {
      filled[part] = header[part];
    }
  });
  replaceDataPage(
    editor,
    {
      ...document,
      header: { ...document.header, ...filled },
      style: { ...style, width: document.style.width },
      filters: getDataPageAttribute(editor.state, "filters"),
      fieldLinks: getDataPageAttribute(editor.state, "fieldLinks"),
    },
    { pageType: template.type },
  );
}
