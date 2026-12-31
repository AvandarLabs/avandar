import { ImageBlock } from "@/views/DataPageView/blocks/ImageBlock/ImageBlock";
import { PictureChangeMenu } from "@/views/DataPageView/pictures/PictureMenu/PictureChangeMenu";
import { PictureSpot } from "@/views/DataPageView/pictures/PictureSpot/PictureSpot";
import { PictureBlockUploadError } from "./PictureBlockUploadError";
import css from "./PictureBlockView.module.css";
import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import type { usePictureBlockEdits } from "./usePictureBlockEdits";
import type { usePictureBlockUpload } from "./usePictureBlockUpload";
import type { ReactNode } from "react";

type Props = {
  block: DataPageDocument.ImageBlock;
  edits: ReturnType<typeof usePictureBlockEdits>;
  file: ReturnType<typeof usePictureBlockUpload>;
  isLeftBehind?: boolean;
  isDropTarget?: boolean;
};

/** Displays the preview, stored image or empty spot inside PictureBlockView. */
export function PictureBlockFrame(props: Props): ReactNode {
  const { block, edits, file, isLeftBehind, isDropTarget } = props;
  const { canEdit, upload, unavailable, onChoose, onRetry } = file;
  if (canEdit && upload?.status === "working") {
    return <PictureSpot onChoose={onChoose} upload={upload} />;
  }
  if (!block.picture) {
    return canEdit ? (
      <PictureSpot
        onChoose={onChoose}
        onRetry={onRetry}
        upload={upload}
        unavailable={unavailable}
        isLeftBehind={isLeftBehind}
        isDropTarget={isDropTarget}
      />
    ) : null;
  }
  const { onSelect: _onSelect, ...menu } = edits;
  return (
    <>
      <ImageBlock block={block} />
      {canEdit ? (
        <>
          <PictureChangeMenu
            {...menu}
            className={css.change}
            unavailable={unavailable}
            onChoose={onChoose}
            alt={block.alt}
            caption={block.caption ?? ""}
          />
          <PictureBlockUploadError upload={upload} onRetry={onRetry} />
        </>
      ) : null}
    </>
  );
}
