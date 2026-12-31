import { useContext, useRef, useState } from "react";
import { isDesktop } from "$/platform/isDesktop";
import { DataPageEditorSessionContext } from "@/views/DataPageView/page/DataPageEditorSession";
import { usePictureUpload } from "@/views/DataPageView/pictures/PictureUploads/usePictureUpload";
import { updatePictureBlock } from "@/views/DataPageView/pictures/updatePictureBlock/updatePictureBlock";
import type { DataPageEditorSession } from "@/views/DataPageView/page/DataPageEditorSession";
import type { PictureFilesStorage } from "@/views/DataPageView/pictures/PictureFilesExtension/PictureFilesExtension";
import type {
  PictureUpload,
  StoredPicture,
} from "@/views/DataPageView/pictures/PictureUploads/PictureUploads";
import type { Editor } from "@tiptap/core";
import type { RefObject } from "react";

type PictureBlockUpload = {
  canEdit: boolean;
  upload: PictureUpload | undefined;
  unavailable: "desktop" | "workspace" | undefined;
  added: boolean;
  inputRef: RefObject<HTMLInputElement | null>;
  onChoose: () => void;
  onFile: (file: File) => void;
  onRetry: () => void;
};

function _applyStoredPicture({
  editor,
  id,
  session,
  stored,
}: {
  editor: Editor;
  id: string;
  session: DataPageEditorSession | undefined;
  stored: StoredPicture;
}): boolean {
  const status = session?.saving?.getSnapshot().status;
  if (session?.isReadOnly || status === "stale" || status === "refused") {
    return false;
  }
  const pending = editor.storage.pictureFiles.pendingAdditions;
  const applied = updatePictureBlock(editor, {
    id,
    changes: {
      picture: { fileId: stored.fileId },
      width: stored.width,
      height: stored.height,
    },
    isPartOfAdding: pending?.has(id) ?? false,
  });
  if (applied) {
    pending?.delete(id);
  }
  return applied;
}

type BlockFile = {
  file: File;
  editor: Editor;
  id: string;
  storage: Pick<
    PictureFilesStorage,
    "uploads" | "dataPageId" | "expectedAccountId"
  >;
  sessionRef: RefObject<DataPageEditorSession | undefined>;
  setAdded: (added: boolean) => void;
};

function _startBlockUpload({
  file,
  editor,
  id,
  storage,
  sessionRef,
  setAdded,
}: BlockFile): void {
  const { uploads, dataPageId, expectedAccountId } = storage;
  if (!dataPageId) {
    return;
  }
  setAdded(false);
  uploads.start({
    key: id,
    file,
    dataPageId,
    expectedAccountId,
    onStored: (stored) => {
      if (
        _applyStoredPicture({ editor, id, session: sessionRef.current, stored })
      ) {
        setAdded(true);
      }
    },
  });
}

/** Connects PictureBlockView's file input and preview to its upload queue. */
export function usePictureBlockUpload(options: {
  editor: Editor;
  id: string;
}): PictureBlockUpload {
  const { editor, id } = options;
  const session = useContext(DataPageEditorSessionContext);
  const sessionRef = useRef(session);
  sessionRef.current = session;
  const inputRef = useRef<HTMLInputElement>(null);
  const [added, setAdded] = useState(false);
  const { uploads, dataPageId, expectedAccountId } =
    editor.storage.pictureFiles;
  const storage = { uploads, dataPageId, expectedAccountId };
  const upload = usePictureUpload({ uploads, key: id });
  const unavailable = isDesktop()
    ? "desktop"
    : dataPageId === undefined
      ? "workspace"
      : undefined;
  return {
    canEdit: editor.isEditable && !session?.isReadOnly,
    upload,
    unavailable,
    added,
    inputRef,
    onChoose: () => {
      inputRef.current?.click();
    },
    onFile: (file) => {
      if (!unavailable) {
        _startBlockUpload({ file, editor, id, storage, sessionRef, setAdded });
      }
    },
    onRetry: () => {
      uploads.tryAgain(id);
    },
  };
}
