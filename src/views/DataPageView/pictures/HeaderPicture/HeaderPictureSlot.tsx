import { Trans } from "@lingui/react/macro";
import { Button } from "@mantine/core";
import { PictureDescription } from "@/views/DataPageView/pictures/PictureDescription/PictureDescription";
import { PictureSpot } from "@/views/DataPageView/pictures/PictureSpot/PictureSpot";
import css from "./HeaderPicture.module.css";
import { HeaderPictureUploadError } from "./HeaderPictureUploadError";
import { HeaderStoredPicture } from "./HeaderStoredPicture";
import type { HeaderPicturePart, useHeaderPicture } from "./useHeaderPicture";
import type { ReactNode } from "react";

type Props = {
  part: HeaderPicturePart;
  controls: ReturnType<typeof useHeaderPicture>;
};

/** Displays the cover or logo slot and its available editing controls. */
export function HeaderPictureSlot({ part, controls }: Props): ReactNode {
  const { editable, value, upload, unavailable, onChoose, onRetry } = controls;
  const canRemoveEmpty =
    editable &&
    !value?.picture &&
    (value !== undefined ||
      upload?.status === "failed" ||
      upload?.status === "refused");
  return (
    <div className={part === "cover" ? css.cover : css.logo}>
      {value?.picture && (!editable || upload?.status !== "working") ? (
        <HeaderStoredPicture
          part={part}
          controls={controls}
          picture={value.picture}
          alt={value.alt}
        />
      ) : editable ? (
        <PictureSpot
          canDrop={false}
          onChoose={onChoose}
          upload={upload}
          unavailable={unavailable}
          onRetry={onRetry}
        />
      ) : null}
      {canRemoveEmpty ? (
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
    </div>
  );
}
