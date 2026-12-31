import { Fragment, Slice } from "@tiptap/pm/model";
import type { DataPage } from "$/models/DataPage/DataPage";
import type { Node as ProseMirrorNode } from "@tiptap/pm/model";

type ChangePicture = (
  attrs: ProseMirrorNode["attrs"],
) => ProseMirrorNode["attrs"];

function _changePictures({
  content,
  change,
}: {
  content: Fragment;
  change: ChangePicture;
}): Fragment {
  return Fragment.from(
    content.content.map((node) => {
      if (node.type.name === "image") {
        return node.type.create(
          { ...node.attrs, ...change(node.attrs) },
          null,
          node.marks,
        );
      }
      return node.isLeaf || node.isTextblock
        ? node
        : node.copy(_changePictures({ content: node.content, change }));
    }),
  );
}

function _changeSlice({
  slice,
  change,
}: {
  slice: Slice;
  change: ChangePicture;
}): Slice {
  return new Slice(
    _changePictures({ content: slice.content, change }),
    slice.openStart,
    slice.openEnd,
  );
}

function _hasHtmlText({
  document,
  clipboard,
}: {
  document: Document;
  clipboard: DataTransfer | null;
}): boolean {
  const html = clipboard?.getData("text/html");
  if (!html) {
    return false;
  }
  const template = document.createElement("template");
  template.innerHTML = html;
  template.content
    .querySelectorAll("script, style, template, noscript")
    .forEach((element) => {
      element.remove();
    });
  return Boolean(template.content.textContent?.trim());
}

/**
 * Lets PictureFilesExtension give rich text precedence and resolve copied
 * picture references against the page receiving a paste.
 */
export const PictureFileClipboard = {
  /** Checks for actual text in the HTML payload so ordinary paste can handle it. */
  hasHtmlText: _hasHtmlText,

  /** Marks copied pictures with their source page and clears transient state. */
  markCopied: (options: {
    slice: Slice;
    dataPageId: DataPage.Id | undefined;
  }): Slice => {
    const { slice, dataPageId } = options;
    return _changeSlice({
      slice,
      change: () => {
        return {
          copiedFrom: dataPageId ?? null,
          isPictureLeftBehind: false,
          pictureUploadToken: null,
        };
      },
    });
  },

  /** Keeps same-page references and describes pictures that need a new file. */
  resolvePasted: (options: {
    slice: Slice;
    dataPageId: DataPage.Id | undefined;
  }): Slice => {
    const { slice, dataPageId } = options;
    return _changeSlice({
      slice,
      change: ({ picture, copiedFrom }) => {
        return picture !== null &&
          "fileId" in picture &&
          copiedFrom !== (dataPageId ?? null)
          ? {
              copiedFrom: null,
              picture: null,
              isPictureLeftBehind: true,
              pictureUploadToken: null,
            }
          : {
              copiedFrom: null,
              isPictureLeftBehind: false,
              pictureUploadToken: null,
            };
      },
    });
  },
};
