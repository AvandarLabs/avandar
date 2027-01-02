import { closeHistory } from "@tiptap/pm/history";
import { isDesktop } from "$/platform/isDesktop";
import { PictureFiles } from "@/clients/dataPages/pictures/PictureFiles/PictureFiles";
import { Logger } from "@/utils/Logger";
import { setBlockAttributes } from "@/views/DataPageView/layout/setBlockAttributes/setBlockAttributes";
import { PictureBlockUpdates } from "@/views/DataPageView/pictures/PictureBlockUpdates/PictureBlockUpdates";
import { createChosenPictureUploads } from "./createChosenPictureUploads";
import { PictureFileInsertion } from "./PictureFileInsertion";
import type { DataPage } from "$/models/DataPage/DataPage";
import type { User } from "$/models/User/User";
import type { PictureInsertion } from "./PictureFileInsertion";
import type { PictureFilesStorage } from "./PictureFilesExtension";
import type { PictureUploadToken } from "@/views/DataPageView/document/blockAdapters/ImageBlockAdapter/ImageBlockAdapter";
import type { StoredPicture } from "@/views/DataPageView/pictures/PictureUploads/PictureUploads";
import type { Editor } from "@tiptap/core";
import type { Node as ProseMirrorNode } from "@tiptap/pm/model";
import type { EditorState, Selection, Transaction } from "@tiptap/pm/state";
import type { EditorView } from "@tiptap/pm/view";

type OpeningPage = {
  dataPageId: DataPage.Id;
  expectedAccountId: User.Id | undefined;
};
type Destination = OpeningPage & {
  doc: ProseMirrorNode;
  selection: Selection;
  insertion: PictureInsertion;
  onInserted?: () => void;
};
type UploadIntent = OpeningPage & { id: string; file: File };
/** Stored file metadata for a picture addition that history can restore. */
export type CompletedPictureAddition = OpeningPage & {
  id: string;
  stored: StoredPicture;
};
type UploadCompletion = Parameters<
  PictureFilesStorage["uploads"]["start"]
>[0]["onStored"];
type UploadContext = {
  editor: Editor;
  storage: PictureFilesStorage;
  intents: WeakMap<PictureUploadToken, UploadIntent>;
  completed: WeakMap<PictureUploadToken, CompletedPictureAddition>;
  uploading: Map<
    string,
    { token: PictureUploadToken; onStored: UploadCompletion }
  >;
  onUnsupported: () => void;
};

type PictureFileGesture = {
  files: File[];
  view: EditorView;
  insertion: PictureInsertion;
  onInserted?: () => void;
};

/** Connects the extension and drop listeners to the editor's upload state. */
export type PictureFileUploads = {
  canAdd: (view: EditorView) => boolean;
  isWorking: (id: string) => boolean;
  addFiles: (gesture: PictureFileGesture) => void;
  chooseForBlock: ReturnType<typeof createChosenPictureUploads>["choose"];
  sync: (view: EditorView) => void;
  restoreCompleted: (state: EditorState) => Transaction | null;
};

function _canAdd({
  storage,
  view,
}: {
  storage: PictureFilesStorage;
  view: EditorView;
}): boolean {
  const status = storage.getSavingStatus?.();
  return (
    view.editable &&
    status !== "stale" &&
    status !== "refused" &&
    storage.dataPageId !== undefined &&
    !isDesktop()
  );
}

function _isOpeningPage({
  storage,
  opening,
}: {
  storage: PictureFilesStorage;
  opening: OpeningPage;
}): boolean {
  return (
    storage.dataPageId === opening.dataPageId &&
    storage.expectedAccountId === opening.expectedAccountId
  );
}

function _canApplyToOpeningPage({
  context,
  opening,
}: {
  context: UploadContext;
  opening: OpeningPage;
}): boolean {
  const { editor, storage } = context;
  return (
    !editor.isDestroyed &&
    _canAdd({ storage, view: editor.view }) &&
    _isOpeningPage({ storage, opening })
  );
}

function _collectAttached({
  context,
  view,
}: {
  context: UploadContext;
  view: EditorView;
}): Map<string, PictureUploadToken> {
  const { storage, intents } = context;
  const attached = new Map<string, PictureUploadToken>();
  if (!_canAdd({ storage, view })) {
    return attached;
  }
  view.state.doc.descendants((node) => {
    if (node.type.name !== "image") {
      return;
    }
    const token = node.attrs.pictureUploadToken as PictureUploadToken | null;
    const intent = token && intents.get(token);
    if (!token || !intent) {
      return;
    }
    if (!_isOpeningPage({ storage, opening: intent })) {
      intents.delete(token);
    } else if (intent.id === node.attrs.id && node.attrs.picture === null) {
      attached.set(intent.id, token);
    }
  });
  return attached;
}

function _startUpload({
  context,
  id,
  token,
}: {
  context: UploadContext;
  id: string;
  token: PictureUploadToken;
}): void {
  const { editor, storage, intents, completed, uploading } = context;
  const intent = intents.get(token)!;
  const { file, dataPageId, expectedAccountId } = intent;
  const onStored: UploadCompletion = (stored) => {
    const { fileId, width, height } = stored;
    if (uploading.get(id)?.onStored !== onStored) {
      return;
    }
    uploading.delete(id);
    intents.delete(token);
    if (!_canApplyToOpeningPage({ context, opening: intent })) {
      return;
    }
    const applied = PictureBlockUpdates.update(editor, {
      id,
      changes: { picture: { fileId }, width, height },
      isPartOfAdding: true,
      pictureUploadToken: token,
    });
    if (applied) {
      completed.set(token, { id, dataPageId, expectedAccountId, stored });
      storage.pendingAdditions.delete(id);
    }
  };
  uploading.set(id, { token, onStored });
  storage.uploads.start({
    key: id,
    file,
    dataPageId,
    expectedAccountId,
    onStored,
  });
}

function _syncUploads({
  context,
  view,
}: {
  context: UploadContext;
  view: EditorView;
}): void {
  const { storage, uploading } = context;
  const attached = _collectAttached({ context, view });
  uploading.forEach(({ token, onStored }, id) => {
    if (attached.get(id) !== token) {
      uploading.delete(id);
      storage.uploads.discard(id, onStored);
    }
  });
  attached.forEach((token, id) => {
    if (!uploading.has(id)) {
      _startUpload({ context, id, token });
    }
  });
}

async function _hasSupportedType(file: File): Promise<boolean> {
  try {
    return (
      PictureFiles.getType(
        new Uint8Array(await file.slice(0, 16).arrayBuffer()),
      ) !== undefined
    );
  } catch (error) {
    Logger.error(error, { devMsg: "A picture file could not be read" });
    return false;
  }
}

function _insertSupportedFiles({
  files,
  destination,
  context,
}: {
  files: File[];
  destination: Destination;
  context: UploadContext;
}): void {
  const { editor, storage, intents } = context;
  const { view } = editor;
  const { doc, insertion, selection, dataPageId, expectedAccountId } =
    destination;
  const current = PictureFileInsertion.rebase({
    original: doc,
    doc: view.state.doc,
    insertion,
  });
  if (
    !current ||
    (current.kind === "spot" &&
      storage.uploads.get(current.spot.id)?.status === "working")
  ) {
    return;
  }
  const result = PictureFileInsertion.createTransaction({
    view,
    current,
    files,
    openingSelection: selection,
  });
  if (!result) {
    return;
  }
  const { tr, added } = result;
  added.forEach(({ token, id, file }) => {
    intents.set(token, { id, file, dataPageId, expectedAccountId });
  });
  view.dispatch(closeHistory(tr).scrollIntoView());
  destination.onInserted?.();
}

async function _prepareFiles({
  files,
  destination,
  context,
}: {
  files: File[];
  destination: Destination;
  context: UploadContext;
}): Promise<void> {
  const { storage, onUnsupported } = context;
  const release = storage.uploads.beginPreparation(files.length);
  try {
    const supported = await Promise.all(files.map(_hasSupportedType));
    if (!_canApplyToOpeningPage({ context, opening: destination })) {
      return;
    }
    if (supported.includes(false)) {
      onUnsupported();
    }
    const valid = files.filter((_file, index) => {
      return supported[index];
    });
    if (valid.length > 0) {
      _insertSupportedFiles({ files: valid, destination, context });
    }
  } finally {
    release();
  }
}

function _addFiles({
  context,
  gesture,
}: {
  context: UploadContext;
  gesture: PictureFileGesture;
}): void {
  const { dataPageId, expectedAccountId } = context.storage;
  const { files, view, insertion, onInserted } = gesture;
  const { doc, selection } = view.state;
  if (dataPageId !== undefined) {
    void _prepareFiles({
      files,
      context,
      destination: {
        dataPageId,
        expectedAccountId,
        doc,
        selection,
        insertion,
        onInserted,
      },
    });
  }
}

function _restoreCompleted({
  context,
  state,
}: {
  context: UploadContext;
  state: EditorState;
}): Transaction | null {
  const { storage, editor } = context;
  if (!_canAdd({ storage, view: editor.view })) {
    return null;
  }
  const { tr } = state;
  state.doc.descendants((node, position) => {
    const token = node.attrs.pictureUploadToken as PictureUploadToken | null;
    const addition = token && context.completed.get(token);
    if (
      addition &&
      addition.id === node.attrs.id &&
      node.attrs.picture === null &&
      _isOpeningPage({ storage, opening: addition })
    ) {
      const { fileId, width, height } = addition.stored;
      setBlockAttributes(tr, {
        position,
        attributes: {
          picture: { fileId },
          pictureWidth: width,
          pictureHeight: height,
          isPictureLeftBehind: false,
          pictureUploadToken: null,
        },
      });
    }
  });
  return tr.docChanged ? tr.setMeta("addToHistory", false) : null;
}

/**
 * Gives PictureFilesExtension one queue for picture file gestures and keeps
 * in-flight uploads synchronized with the editor's picture history.
 */
export function createPictureFileUploads(
  options: Pick<UploadContext, "editor" | "storage" | "onUnsupported">,
): PictureFileUploads {
  const { editor, storage, onUnsupported } = options;
  const context: UploadContext = {
    editor,
    storage,
    onUnsupported,
    // The file is retained while the document or history holds its token.
    intents: new WeakMap(),
    completed: new WeakMap(),
    uploading: new Map(),
  };
  const chooser = createChosenPictureUploads({
    editor,
    storage,
    completed: context.completed,
    canAdd: (view) => {
      return _canAdd({ storage, view });
    },
  });
  return {
    canAdd: (view) => {
      return _canAdd({ storage, view });
    },
    isWorking: (id) => {
      return storage.uploads.get(id)?.status === "working";
    },
    addFiles: (gesture) => {
      _addFiles({ context, gesture });
    },
    chooseForBlock: chooser.choose,
    restoreCompleted: (state) => {
      return _restoreCompleted({ context, state });
    },
    sync: (view) => {
      chooser.sync();
      _syncUploads({ context, view });
    },
  };
}
