import { i18n } from "@lingui/core";
import { msg } from "@lingui/core/macro";
import { Extension } from "@tiptap/core";
import { Plugin } from "@tiptap/pm/state";
import { notifyError } from "@/utils/notifications/notify";
import { createPictureUploads } from "@/views/DataPageView/pictures/PictureUploads/PictureUploads";
import { createPictureFileUploads } from "./createPictureFileUploads";
import { PictureFileClipboard } from "./PictureFileClipboard";
import { PictureFileDrop } from "./PictureFileDrop";
import { PictureFileInsertion } from "./PictureFileInsertion";
import type { DataPage } from "$/models/DataPage/DataPage";
import type { User } from "$/models/User/User";
import type { PictureFileUploads } from "./createPictureFileUploads";
import type { PictureFileDropTarget } from "./PictureFileDrop";
import type { PictureUploads } from "@/views/DataPageView/pictures/PictureUploads/PictureUploads";
import type { DataPageSaving } from "@/views/DataPageView/storage/useDataPageSaving/useDataPageSaving";
import type { PluginView } from "@tiptap/pm/state";
import type { EditorProps, EditorView } from "@tiptap/pm/view";

/** Identifies the saved page and account for a newly created editor. */
export type PictureFilesOptions = {
  dataPageId: DataPage.Id | undefined;
  expectedAccountId: User.Id | undefined;
};

/**
 * Exposes the upload queue and file gesture entry points to the page editor
 * and lets createPictureFileUploads read the live page, account and save state.
 */
export type PictureFilesStorage = {
  uploads: PictureUploads;
  dataPageId: DataPage.Id | undefined;
  expectedAccountId: User.Id | undefined;
  getSavingStatus?: () => DataPageSaving["status"];
  listenForBodyFileDrops?: (body: HTMLElement) => () => void;
  /**
   * Lets the opening input offer file gestures before trying rich or plain
   * text.
   */
  pasteAtPageStart?: (event: ClipboardEvent, onInserted: () => void) => boolean;
  chooseForBlock?: PictureFileUploads["chooseForBlock"];
  pendingAdditions: Set<string>;
};

declare module "@tiptap/core" {
  interface Storage {
    pictureFiles: PictureFilesStorage;
  }
}

function _pasteFiles({
  view,
  event,
  uploads,
  onInsertedAtPageStart,
}: {
  view: EditorView;
  event: ClipboardEvent;
  uploads: PictureFileUploads;
  onInsertedAtPageStart?: () => void;
}): boolean {
  const clipboard = event.clipboardData;
  const files = Array.from(clipboard?.files ?? []);
  if (
    !files.length ||
    PictureFileClipboard.hasHtmlText({
      document: view.dom.ownerDocument,
      clipboard,
    })
  ) {
    return false;
  }
  if (uploads.canAdd(view)) {
    uploads.addFiles({
      files,
      view,
      insertion: onInsertedAtPageStart
        ? { kind: "paste", position: 0, range: undefined, beforeBlock: true }
        : PictureFileInsertion.capturePaste(view.state),
      onInserted: onInsertedAtPageStart,
    });
  }
  return true;
}

function _preventUnavailableFilePaste({
  view,
  event,
  uploads,
}: {
  view: EditorView;
  event: ClipboardEvent;
  uploads: PictureFileUploads;
}): boolean {
  if (
    !event.clipboardData?.files.length ||
    uploads.canAdd(view) ||
    PictureFileClipboard.hasHtmlText({
      document: view.dom.ownerDocument,
      clipboard: event.clipboardData,
    })
  ) {
    return false;
  }
  event.preventDefault();
  return true;
}

function _createPluginView({
  view,
  uploads,
}: {
  view: EditorView;
  uploads: PictureFileUploads;
}): PluginView {
  const stopListening = PictureFileDrop.listen({
    view,
    area: view.dom,
    uploads,
  });
  const line = PictureFileDrop.createLine(view);
  return {
    destroy: () => {
      stopListening();
      line.remove();
    },
    update: (current, previous) => {
      PictureFileDrop.updateLine({ view: current, line });
      if (current.state.doc !== previous.doc) {
        uploads.sync(current);
      }
    },
  };
}

function _createPluginProps({
  storage,
  uploads,
}: {
  storage: PictureFilesStorage;
  uploads: PictureFileUploads;
}): EditorProps<Plugin<PictureFileDropTarget | null>> {
  return {
    decorations: PictureFileDrop.getDecorations,
    handleDOMEvents: {
      paste: (view, event) => {
        return _preventUnavailableFilePaste({ view, event, uploads });
      },
    },
    handlePaste: (view, event) => {
      return _pasteFiles({ view, event, uploads });
    },
    transformCopied: (slice) => {
      return PictureFileClipboard.markCopied({
        slice,
        dataPageId: storage.dataPageId,
      });
    },
    transformPasted: (slice) => {
      return PictureFileClipboard.resolvePasted({
        slice,
        dataPageId: storage.dataPageId,
      });
    },
  };
}

/** Holds the page's picture uploads and accepts file gestures in its editor. */
export const PictureFilesExtension = Extension.create<
  PictureFilesOptions,
  PictureFilesStorage
>({
  name: "pictureFiles",
  priority: 1020,
  addOptions() {
    return { dataPageId: undefined, expectedAccountId: undefined };
  },
  addStorage() {
    return {
      uploads: createPictureUploads(),
      dataPageId: this.options.dataPageId,
      expectedAccountId: this.options.expectedAccountId,
      pendingAdditions: new Set<string>(),
    };
  },
  addProseMirrorPlugins() {
    const { storage, editor } = this;
    const uploads = createPictureFileUploads({
      editor,
      storage,
      onUnsupported: () => {
        notifyError(i18n._(msg`Use a PNG, JPEG or WebP picture`));
      },
    });
    storage.chooseForBlock = uploads.chooseForBlock;
    storage.listenForBodyFileDrops = (body) => {
      return PictureFileDrop.listen({ view: editor.view, area: body, uploads });
    };
    storage.pasteAtPageStart = (event, onInserted) => {
      return _pasteFiles({
        view: editor.view,
        event,
        uploads,
        onInsertedAtPageStart: onInserted,
      });
    };
    return [
      new Plugin({
        key: PictureFileDrop.key,
        state: PictureFileDrop.state,
        appendTransaction: (_transactions, previous, current) => {
          return previous.doc === current.doc
            ? null
            : uploads.restoreCompleted(current);
        },
        view: (view) => {
          return _createPluginView({ view, uploads });
        },
        props: _createPluginProps({ storage, uploads }),
      }),
    ];
  },
  onDestroy() {
    this.storage.uploads.destroy();
  },
});
