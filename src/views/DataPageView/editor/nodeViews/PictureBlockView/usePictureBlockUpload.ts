import { useContext, useRef, useState } from "react";
import { isDesktop } from "$/platform/isDesktop";
import { DataPageEditorSessionContext } from "@/views/DataPageView/page/DataPageEditorSession";
import { usePictureUpload } from "@/views/DataPageView/pictures/PictureUploads/usePictureUpload";
import { updatePictureBlock } from "@/views/DataPageView/pictures/updatePictureBlock/updatePictureBlock";
import type { PictureUploadToken } from "@/views/DataPageView/document/blockAdapters/ImageBlockAdapter";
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

function _applyStoredPicture({
  editor,
  id,
  session,
  stored,
  token,
}: {
  editor: Editor;
  id: string;
  session: DataPageEditorSession | undefined;
  stored: StoredPicture;
  token: PictureUploadToken;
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
    pictureUploadToken: token,
  });
  if (applied) {
    pending?.delete(id);
  }
  return applied;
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
  const { uploads, dataPageId, chooseForBlock } =
    editor.storage.pictureFiles;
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
        setAdded(false);
        chooseForBlock?.({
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
    },
    onRetry: () => {
      uploads.tryAgain(id);
    },
  };
}
