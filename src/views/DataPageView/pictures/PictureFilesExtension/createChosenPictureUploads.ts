import { uuid } from "$/lib/uuid";
import { setBlockAttributes } from "@/views/DataPageView/layout/setBlockAttributes/setBlockAttributes";
import { PictureBlockUpdates } from "@/views/DataPageView/pictures/PictureBlockUpdates/PictureBlockUpdates";
import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import type { CompletedPictureAddition } from "./createPictureFileUploads";
import type { PictureFilesStorage } from "./PictureFilesExtension";
import type { PictureUploadToken } from "@/views/DataPageView/document/blockAdapters/ImageBlockAdapter/ImageBlockAdapter";
import type {
  PictureUploads,
  StoredPicture,
} from "@/views/DataPageView/pictures/PictureUploads/PictureUploads";
import type { Editor } from "@tiptap/core";
import type { EditorView } from "@tiptap/pm/view";

type BlockFileChoice = {
  id: string;
  file: File;
  onStored: (stored: StoredPicture, token: PictureUploadToken) => void;
};
type ChosenUpload = Pick<
  CompletedPictureAddition,
  "dataPageId" | "expectedAccountId"
> & {
  token: PictureUploadToken;
  picture: DataPageDocument.Picture | null;
  onStored: Parameters<PictureUploads["start"]>[0]["onStored"];
};

type Options = {
  editor: Editor;
  storage: PictureFilesStorage;
  canAdd: (view: EditorView) => boolean;
  completed: WeakMap<PictureUploadToken, CompletedPictureAddition>;
};
type Context = Options & { chosen: Map<string, ChosenUpload> };
type ChosenPictureUploads = {
  choose: (choice: BlockFileChoice) => void;
  sync: () => void;
};

function _stillTargetsPicture(options: {
  context: Context;
  id: string;
  upload: ChosenUpload;
}): boolean {
  const {
    context: { editor, storage, canAdd },
    id,
    upload,
  } = options;
  if (editor.isDestroyed || !canAdd(editor.view)) {
    return false;
  }
  const position = PictureBlockUpdates.findById(editor.state.doc, id);
  const attrs =
    position === undefined
      ? undefined
      : editor.state.doc.nodeAt(position)?.attrs;
  return (
    attrs?.pictureUploadToken === upload.token &&
    attrs.picture === upload.picture &&
    storage.dataPageId === upload.dataPageId &&
    storage.expectedAccountId === upload.expectedAccountId
  );
}

function _tagPictureBlock({ editor, id }: { editor: Editor; id: string }) {
  const position = PictureBlockUpdates.findById(editor.state.doc, id);
  if (position === undefined) {
    return;
  }
  const attrs = editor.state.doc.nodeAt(position)!.attrs;
  const picture: DataPageDocument.Picture | null = attrs.picture;
  const pendingToken = attrs.pictureUploadToken as PictureUploadToken | null;
  if (
    pendingToken &&
    picture === null &&
    editor.storage.pictureFiles.pendingAdditions.has(id)
  ) {
    // Earlier history entries already carry the pending addition's token.
    return { picture, token: pendingToken };
  }
  const token = { id: uuid() };
  const tr = setBlockAttributes(editor.state.tr, {
    position,
    attributes: { pictureUploadToken: token },
  });
  // Bind the file to this block without adding a saved edit or undo step.
  editor.view.dispatch(
    tr.setMeta("addToHistory", false).setMeta("preventUpdate", true),
  );
  return { picture, token };
}

function _applyChosenPicture({
  context,
  choice,
  upload,
  stored,
}: {
  context: Context;
  choice: BlockFileChoice;
  upload: ChosenUpload;
  stored: StoredPicture;
}): void {
  const { id, onStored: apply } = choice;
  if (!_stillTargetsPicture({ context, id, upload })) {
    return;
  }
  const { storage, completed } = context;
  const { picture, token, dataPageId, expectedAccountId } = upload;
  const adding = storage.pendingAdditions.has(id) && picture === null;
  apply(stored, token);
  if (adding && !storage.pendingAdditions.has(id)) {
    completed.set(token, { id, dataPageId, expectedAccountId, stored });
  }
}

function _chooseForBlock(options: {
  context: Context;
  choice: BlockFileChoice;
}): void {
  const { context, choice } = options;
  const { editor, storage, canAdd, chosen } = context;
  const { id, file } = choice;
  const { dataPageId, expectedAccountId } = storage;
  if (!dataPageId || editor.isDestroyed || !canAdd(editor.view)) {
    return;
  }
  const target = _tagPictureBlock({ editor, id });
  if (!target) {
    return;
  }
  const upload: ChosenUpload = {
    ...target,
    dataPageId,
    expectedAccountId,
    onStored: (stored) => {
      if (chosen.get(id) !== upload) {
        return;
      }
      chosen.delete(id);
      _applyChosenPicture({ context, choice, upload, stored });
    },
  };
  chosen.set(id, upload);
  storage.uploads.start({
    key: id,
    file,
    dataPageId,
    expectedAccountId,
    onStored: upload.onStored,
  });
}

/**
 * Binds chooser uploads to the picture history of their block for
 * createPictureFileUploads. A retry keeps the same target as its first try.
 */
export function createChosenPictureUploads(
  options: Options,
): ChosenPictureUploads {
  const context: Context = { ...options, chosen: new Map() };
  return {
    choose: (choice: BlockFileChoice): void => {
      _chooseForBlock({ context, choice });
    },
    sync: (): void => {
      context.chosen.forEach((upload, id) => {
        if (!_stillTargetsPicture({ context, id, upload })) {
          // Undo must end the attempt even if redo restores the same token.
          context.chosen.delete(id);
          context.storage.uploads.discard(id, upload.onStored);
        }
      });
    },
  };
}
