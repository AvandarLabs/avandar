import { PictureSpot } from "@/views/DataPageView/pictures/PictureSpot/PictureSpot";
import { HeaderStoredPicture } from "../HeaderStoredPicture/HeaderStoredPicture";
import css from "./HeaderPictureSlot.module.css";
import { HeaderPictureSlotControls } from "./HeaderPictureSlotControls";
import { useHeaderPictureFiles } from "./useHeaderPictureFiles";
import type { HeaderPicturePart, useHeaderPicture } from "../useHeaderPicture";
import type { ReactNode } from "react";

type Props = {
  part: HeaderPicturePart;
  controls: ReturnType<typeof useHeaderPicture>;
};

/** Displays the cover or logo slot and its available editing controls. */
export function HeaderPictureSlot({ part, controls }: Props): ReactNode {
  const { editable, value, upload, unavailable, onChoose, onRetry } = controls;
  const { isDropTarget, handlers } = useHeaderPictureFiles({
    canAdd: controls.canAdd,
    onFile: controls.onFile,
  });
  const className =
    part === "cover" ? css.headerPictureSlotCover : css.headerPictureSlotLogo;
  return (
    <div
      className={className}
      data-page-wide={part === "cover" ? "" : undefined}
    >
      {value?.picture && (!editable || upload?.status !== "working") ? (
        <HeaderStoredPicture
          part={part}
          controls={controls}
          picture={value.picture}
          alt={value.alt}
        />
      ) : editable ? (
        <div {...(!value?.picture ? handlers : {})}>
          <PictureSpot
            isDropTarget={isDropTarget}
            onChoose={onChoose}
            upload={upload}
            unavailable={unavailable}
            onRetry={onRetry}
          />
        </div>
      ) : null}
      <HeaderPictureSlotControls controls={controls} />
    </div>
  );
}
