import { Trans } from "@lingui/react/macro";
import { Button } from "@mantine/core";
import { PictureDescription } from "@/views/DataPageView/pictures/PictureDescription/PictureDescription";
import { PictureSpot } from "@/views/DataPageView/pictures/PictureSpot/PictureSpot";
import { HeaderPictureUploadError } from "../HeaderPictureUploadError/HeaderPictureUploadError";
import { HeaderStoredPicture } from "../HeaderStoredPicture/HeaderStoredPicture";
import css from "./HeaderPictureSlot.module.css";
import { useHeaderPictureFiles } from "./useHeaderPictureFiles";
import type { HeaderPicturePart, useHeaderPicture } from "../useHeaderPicture";
import type { ReactNode } from "react";

type Props = {
  part: HeaderPicturePart;
  controls: ReturnType<typeof useHeaderPicture>;
};

function _canRemoveEmptyPicture({
  editable,
  value,
  upload,
}: Props["controls"]) {
  return (
    editable &&
    !value?.picture &&
    (value !== undefined ||
      upload?.status === "failed" ||
      upload?.status === "refused")
  );
}

function _renderPictureControls(controls: Props["controls"]): ReactNode {
  const { editable, value, upload, onRetry } = controls;
  return (
    <>
      {_canRemoveEmptyPicture(controls) ? (
        <Button
          variant="subtle"
          color="danger"
          size="compact-sm"
          onClick={controls.onRemove}
        >
          <Trans>Remove</Trans>
        </Button>
      ) : null}
      {editable && value?.picture ? (
        <HeaderPictureUploadError upload={upload} onRetry={onRetry} />
      ) : null}
      {editable && value ? (
        <PictureDescription value={value.alt} onSave={controls.onAlt} />
      ) : null}
    </>
  );
}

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
      {_renderPictureControls(controls)}
    </div>
  );
}
