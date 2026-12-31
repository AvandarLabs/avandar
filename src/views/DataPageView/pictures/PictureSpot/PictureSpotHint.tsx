import { Trans } from "@lingui/react/macro";
import type { PictureUpload } from "@/views/DataPageView/pictures/PictureUploads/PictureUploads";
import type { ReactNode } from "react";

type Props = {
  upload?: PictureUpload;
  unavailable?: "workspace" | "desktop";
  isLeftBehind?: boolean;
  canDrop?: boolean;
  isDropTarget?: boolean;
};

/** Explains the current file choice, refusal or drop target in PictureSpot. */
export function PictureSpotHint({
  upload,
  unavailable,
  isLeftBehind,
  canDrop = true,
  isDropTarget = false,
}: Props): ReactNode {
  if (unavailable === "workspace") {
    return (
      <Trans>
        Pictures can be added once the page is saved in a workspace.
      </Trans>
    );
  }
  if (unavailable === "desktop") {
    return (
      <Trans>
        Add pictures in your browser. They show up here as descriptions.
      </Trans>
    );
  }
  if (isDropTarget) {
    return <Trans>Drop to add</Trans>;
  }
  if (upload?.status === "refused") {
    return upload.reason === "wrong_type" ? (
      <Trans>Use a PNG, JPEG or WebP picture</Trans>
    ) : upload.reason === "too_large" ? (
      <Trans>This picture is too large. Use one under 50 MB</Trans>
    ) : (
      <Trans>We couldn't read this picture. Try another one</Trans>
    );
  }
  if (upload?.status === "failed") {
    return <Trans>The picture was not added.</Trans>;
  }
  if (isLeftBehind) {
    return <Trans>The picture itself was not copied. Choose it again.</Trans>;
  }
  return canDrop ? <Trans>or drop one here</Trans> : null;
}
