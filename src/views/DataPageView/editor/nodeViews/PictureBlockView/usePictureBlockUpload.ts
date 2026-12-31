import { useContext, useRef, useState } from "react";
import { isDesktop } from "$/platform/isDesktop";
import { DataPageEditorSessionContext } from "@/views/DataPageView/page/DataPageEditorSession";
import { PictureBlockUpdates } from "@/views/DataPageView/pictures/PictureBlockUpdates/PictureBlockUpdates";
import { usePictureUpload } from "@/views/DataPageView/pictures/PictureUploads/usePictureUpload";
import type { PictureUploadToken } from "@/views/DataPageView/document/blockAdapters/ImageBlockAdapter/ImageBlockAdapter";
import type { DataPageEditorSession } from "@/views/DataPageView/page/DataPageEditorSession";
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

type ApplyStoredPictureOptions = {
  editor: Editor;
  id: string;
  session: DataPageEditorSession | undefined;
  stored: StoredPicture;
  token: PictureUploadToken;
};

function _applyStoredPicture(options: ApplyStoredPictureOptions): boolean {
  const { editor, id, session, stored, token } = options;
  const status = session?.saving?.getSnapshot().status;
  if (session?.isReadOnly || status === "stale" || status === "refused") {
    return false;
  }
  const pending = editor.storage.pictureFiles.pendingAdditions;
  const applied = PictureBlockUpdates.update(editor, {
    id,
    changes: {
      picture: { fileId: stored.fileId },
      width: stored.width,
      height: stored.height,
    },
    isPartOfAdding: pending?.has(id) ?? false,
    pictureUploadToken: token,
  });
  if (applied) {
    pending?.delete(id);
  }
  return applied;
}

type ChooseBlockFileOptions = {
  editor: Editor;
  id: string;
  file: File;
  sessionRef: RefObject<DataPageEditorSession | undefined>;
  setAdded: (value: boolean) => void;
};

function _chooseBlockFile(options: ChooseBlockFileOptions): void {
  const { editor, id, file, sessionRef, setAdded } = options;
  setAdded(false);
  editor.storage.pictureFiles.chooseForBlock?.({
    id,
    file,
    onStored: (stored, token) => {
      if (
        _applyStoredPicture({
          editor,
          id,
          session: sessionRef.current,
          stored,
          token,
        })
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
  const { uploads, dataPageId } = editor.storage.pictureFiles;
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
        _chooseBlockFile({ editor, id, file, sessionRef, setAdded });
      }
    },
    onRetry: () => {
      uploads.tryAgain(id);
    },
  };
}
