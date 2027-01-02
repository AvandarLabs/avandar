import { useLingui } from "@lingui/react/macro";
import { useEffect, useRef, useState } from "react";
import { isDesktop } from "$/platform/isDesktop";
import {
  getDataPageAttribute,
  setDataPageAttribute,
} from "@/views/DataPageView/editor/dataPageAttributes";
import {
  useDataPageAttribute,
  useDataPageEditorSession,
} from "@/views/DataPageView/page/DataPageEditorSession";
import { usePictureUpload } from "@/views/DataPageView/pictures/PictureUploads/usePictureUpload";
import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import type { DataPageEditorSession } from "@/views/DataPageView/page/DataPageEditorSession";
import type { PictureFilesStorage } from "@/views/DataPageView/pictures/PictureFilesExtension/PictureFilesExtension";
import type { PictureUpload } from "@/views/DataPageView/pictures/PictureUploads/PictureUploads";
import type { Editor } from "@tiptap/core";
import type { Transaction } from "@tiptap/pm/state";
import type { RefObject } from "react";

/** Identifies the cover or logo field that HeaderPicture edits. */
export type HeaderPicturePart = "cover" | "logo";

/** Stable upload slots shared by the header and page setup. */
export const HEADER_UPLOAD_KEYS = {
  /** The cover picture upload slot. */
  cover: Symbol("cover"),
  /** The logo upload slot. */
  logo: Symbol("logo"),
};

/** Checks whether template replacement needs to retain the picture slot. */
export function hasHeaderPictureUpload(
  editor: Editor,
  part: HeaderPicturePart,
): boolean {
  return (
    editor.storage.pictureFiles?.uploads.get(HEADER_UPLOAD_KEYS[part]) !==
    undefined
  );
}

type HeaderPictureFile = {
  upload: PictureUpload | undefined;
  unavailable: "desktop" | "workspace" | undefined;
  onFile: (file: File) => void;
  canAdd: () => boolean;
  onRetry: () => void;
};

type HeaderPictureEdits = {
  opened: boolean;
  onOpen: () => void;
  onClose: () => void;
  onRemove: () => void;
  onAlt: (alt: string) => void;
};

type HeaderPictureControls = HeaderPictureFile &
  HeaderPictureEdits & {
    value: DataPageDocument.HeaderPicture | undefined;
    editable: boolean;
    isReadOnly: boolean;
    inputRef: RefObject<HTMLInputElement | null>;
    onChoose: () => void;
  };

function _setHeaderPicture({
  editor,
  part,
  value,
  burst,
}: {
  editor: Editor;
  part: HeaderPicturePart;
  value: DataPageDocument.HeaderPicture | undefined;
  burst?: string;
}): void {
  const { [part]: _previous, ...rest } = getDataPageAttribute(
    editor.state,
    "header",
  );
  setDataPageAttribute(editor, {
    name: "header",
    value: value === undefined ? rest : { ...rest, [part]: value },
    burst,
  });
}

function useHeaderPictureRevision({
  editor,
  part,
}: {
  editor: Editor;
  part: HeaderPicturePart;
}): RefObject<number> {
  const revision = useRef(0);
  const trackHeaderPictureRevision = () => {
    const onTransaction = ({ transaction }: { transaction: Transaction }) => {
      const before = transaction.before.attrs.header?.[part];
      const after = transaction.doc.attrs.header?.[part];
      if (
        JSON.stringify(before?.picture) !== JSON.stringify(after?.picture) ||
        (before === undefined) !== (after === undefined)
      ) {
        revision.current += 1;
        editor.storage.pictureFiles?.uploads.discard(HEADER_UPLOAD_KEYS[part]);
      }
    };
    editor.on("transaction", onTransaction);
    return () => {
      editor.off("transaction", onTransaction);
    };
  };
  useEffect(trackHeaderPictureRevision, [editor, part]);
  return revision;
}

function _canApplyHeaderUpload({
  editor,
  session,
}: {
  editor: Editor;
  session: DataPageEditorSession;
}): boolean {
  const status = session.saving?.getSnapshot().status;
  return (
    !editor.isDestroyed &&
    editor.isEditable &&
    !session.isReadOnly &&
    status !== "stale" &&
    status !== "refused"
  );
}

type HeaderUpload = {
  editor: Editor;
  storage: PictureFilesStorage | undefined;
  sessionRef: RefObject<DataPageEditorSession>;
  part: HeaderPicturePart;
  revision: RefObject<number>;
  file: File;
  onAdded: () => void;
};

function _startHeaderUpload(options: HeaderUpload): void {
  const { editor, storage, sessionRef, part, revision, file, onAdded } =
    options;
  const uploads = storage?.uploads;
  if (!storage?.dataPageId || !uploads) {
    return;
  }
  const { dataPageId, expectedAccountId } = storage;
  const initialRevision = revision.current;
  uploads.start({
    key: HEADER_UPLOAD_KEYS[part],
    file,
    dataPageId,
    expectedAccountId,
    onStored: ({ fileId }) => {
      if (
        !_canApplyHeaderUpload({ editor, session: sessionRef.current }) ||
        storage.dataPageId !== dataPageId ||
        storage.expectedAccountId !== expectedAccountId ||
        revision.current !== initialRevision
      ) {
        return;
      }
      _setHeaderPicture({
        editor,
        part,
        value: {
          picture: { fileId },
          alt: getDataPageAttribute(editor.state, "header")[part]?.alt ?? "",
        },
      });
      onAdded();
    },
  });
}

function useHeaderUploadAnnouncements(options: {
  editor: Editor;
  sessionRef: RefObject<DataPageEditorSession>;
  announceProgress: boolean;
  uploadStatus: PictureUpload["status"] | undefined;
}): () => void {
  const { editor, sessionRef, announceProgress, uploadStatus } = options;
  const { t } = useLingui();
  const announceUploadProgress = () => {
    if (
      !announceProgress ||
      sessionRef.current.isReadOnly ||
      !editor.isEditable
    ) {
      return;
    }
    const { interactions } = sessionRef.current;
    if (uploadStatus === "working") {
      interactions?.announce(t`Adding picture`);
    } else if (uploadStatus === "refused" || uploadStatus === "failed") {
      interactions?.announce(t`The picture was not added.`);
    }
  };
  useEffect(announceUploadProgress, [
    announceProgress,
    editor,
    sessionRef,
    t,
    uploadStatus,
  ]);
  return () => {
    sessionRef.current.interactions?.announce(t`Picture added`);
  };
}

function _getUploadUnavailability(
  dataPageId: PictureFilesStorage["dataPageId"],
): HeaderPictureFile["unavailable"] {
  return isDesktop() ? "desktop" : !dataPageId ? "workspace" : undefined;
}

function useHeaderPictureFile(options: {
  editor: Editor;
  sessionRef: RefObject<DataPageEditorSession>;
  part: HeaderPicturePart;
  announceProgress: boolean;
}): HeaderPictureFile {
  const { editor, sessionRef, part, announceProgress } = options;
  const revision = useHeaderPictureRevision({ editor, part });
  const storage = editor.storage.pictureFiles;
  const uploads = storage?.uploads;
  const upload = usePictureUpload({ uploads, key: HEADER_UPLOAD_KEYS[part] });
  const onAdded = useHeaderUploadAnnouncements({
    editor,
    sessionRef,
    announceProgress,
    uploadStatus: upload?.status,
  });
  const unavailable = _getUploadUnavailability(storage?.dataPageId);
  return {
    upload,
    unavailable,
    canAdd: () => {
      return (
        !unavailable &&
        uploads?.get(HEADER_UPLOAD_KEYS[part])?.status !== "working" &&
        _canApplyHeaderUpload({ editor, session: sessionRef.current })
      );
    },
    onFile: (file) => {
      if (!unavailable) {
        _startHeaderUpload({ ...options, storage, revision, file, onAdded });
      }
    },
    onRetry: () => {
      uploads?.tryAgain(HEADER_UPLOAD_KEYS[part]);
    },
  };
}

function useHeaderPictureEdits({
  editor,
  sessionRef,
  part,
}: {
  editor: Editor;
  sessionRef: RefObject<DataPageEditorSession>;
  part: HeaderPicturePart;
}): HeaderPictureEdits {
  const uploads = editor.storage.pictureFiles?.uploads;
  const [opened, setOpened] = useState(false);
  return {
    opened,
    onOpen: () => {
      setOpened(true);
    },
    onClose: () => {
      setOpened(false);
    },
    onRemove: () => {
      if (editor.isEditable && !sessionRef.current.isReadOnly) {
        uploads?.discard(HEADER_UPLOAD_KEYS[part]);
        if (getDataPageAttribute(editor.state, "header")[part] !== undefined) {
          _setHeaderPicture({ editor, part, value: undefined });
        }
      }
      setOpened(false);
    },
    onAlt: (alt) => {
      const value = getDataPageAttribute(editor.state, "header")[part];
      if (
        value &&
        editor.isEditable &&
        !sessionRef.current.isReadOnly &&
        value.alt !== alt
      ) {
        const burst = opened ? `header-picture:${part}:alt` : undefined;
        _setHeaderPicture({ editor, part, value: { ...value, alt }, burst });
      }
    },
  };
}

/** Connects HeaderPicture's chooser and edits to the live editor session. */
export function useHeaderPicture({
  part,
  announceProgress,
}: Readonly<{
  part: HeaderPicturePart;
  announceProgress: boolean;
}>): HeaderPictureControls {
  const session = useDataPageEditorSession();
  const sessionRef = useRef(session);
  sessionRef.current = session;
  const { editor, isReadOnly } = session;
  const value = useDataPageAttribute("header")[part];
  const pictureFile = useHeaderPictureFile({
    editor,
    sessionRef,
    part,
    announceProgress,
  });
  const edits = useHeaderPictureEdits({ editor, sessionRef, part });
  const inputRef = useRef<HTMLInputElement>(null);
  return {
    ...pictureFile,
    ...edits,
    value,
    editable: !isReadOnly && editor.isEditable,
    isReadOnly,
    inputRef,
    onChoose: () => {
      inputRef.current?.click();
    },
  };
}
