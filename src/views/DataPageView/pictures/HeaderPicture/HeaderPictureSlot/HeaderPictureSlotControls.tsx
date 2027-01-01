import { Trans } from "@lingui/react/macro";
import { Button } from "@mantine/core";
import { PictureDescription } from "@/views/DataPageView/pictures/PictureDescription/PictureDescription";
import { HeaderPictureUploadError } from "../HeaderPictureUploadError/HeaderPictureUploadError";
import type { ReactNode } from "react";
import type { useHeaderPicture } from "../useHeaderPicture";

type Props = {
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

/** Shows the removal, retry and description controls for HeaderPictureSlot. */
export function HeaderPictureSlotControls({ controls }: Props): ReactNode {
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
