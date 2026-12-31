import { VisuallyHidden } from "@mantine/core";
import { PictureDescription } from "@/views/DataPageView/pictures/PictureDescription/PictureDescription";
import { PictureFileInput } from "@/views/DataPageView/pictures/PictureFileInput";
import { PictureBlockFrame } from "./PictureBlockFrame";
import { PictureBlockUploadError } from "./PictureBlockUploadError";
import css from "./PictureBlockView.module.css";
import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import type { usePictureBlockEdits } from "./usePictureBlockEdits";
import type { usePictureBlockUpload } from "./usePictureBlockUpload";
import type { ReactNodeViewProps } from "@tiptap/react";
import type { ReactNode } from "react";

type Props = {
  node: ReactNodeViewProps["node"];
  decorations: ReactNodeViewProps["decorations"];
  edits: ReturnType<typeof usePictureBlockEdits>;
  file: ReturnType<typeof usePictureBlockUpload>;
  status: string;
};

function _getImageBlock(node: Props["node"]): DataPageDocument.ImageBlock {
  const { id, picture, alt, caption, pictureWidth, pictureHeight } = node.attrs;
  return {
    type: "image",
    id,
    picture,
    alt: alt ?? "",
    caption: caption ?? undefined,
    width: pictureWidth ?? undefined,
    height: pictureHeight ?? undefined,
  };
}

/** Shows the picture, chooser and description inside PictureBlockView. */
export function PictureBlockContent(props: Props): ReactNode {
  const { node, decorations, edits, file, status } = props;
  const block = _getImageBlock(node);
  const { canEdit, inputRef, onFile, upload, onRetry } = file;
  const isDropTarget = decorations?.some((decoration) => {
    return decoration.spec.isPictureDropTarget === true;
  });
  return (
    <div
      className={css.content}
      onDragStartCapture={(event) => {
        event.preventDefault();
      }}
    >
      {canEdit ? (
        <PictureFileInput inputRef={inputRef} onFile={onFile} />
      ) : null}
      <VisuallyHidden role="status">{status}</VisuallyHidden>
      <div className={css.frame}>
        <PictureBlockFrame
          block={block}
          edits={edits}
          file={file}
          isLeftBehind={node.attrs.isPictureLeftBehind}
          isDropTarget={isDropTarget}
        />
      </div>
      {canEdit && block.picture ? (
        <PictureBlockUploadError upload={upload} onRetry={onRetry} />
      ) : null}
      {canEdit ? (
        <PictureDescription
          onEscape={edits.onSelect}
          value={block.alt}
          onSave={(value) => {
            if (value !== block.alt) {
              edits.onAlt(value);
            }
          }}
        />
      ) : null}
    </div>
  );
}
