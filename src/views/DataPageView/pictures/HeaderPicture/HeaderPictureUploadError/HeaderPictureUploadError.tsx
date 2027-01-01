import { Trans } from "@lingui/react/macro";
import css from "./HeaderPictureUploadError.module.css";
import type { PictureUpload } from "@/views/DataPageView/pictures/PictureUploads/PictureUploads";
import type { ReactNode } from "react";

type Props = { upload: PictureUpload | undefined; onRetry: () => void };

/** Explains an unsuccessful replacement inside a filled HeaderPictureSlot. */
export function HeaderPictureUploadError({
  upload,
  onRetry,
}: Props): ReactNode {
  if (upload?.status === "failed") {
    return (
      <div className={css.headerPictureUploadError}>
        <Trans>The picture was not added.</Trans>{" "}
        <button type="button" onClick={onRetry}>
          <Trans>Try again</Trans>
        </button>
      </div>
    );
  }
  if (upload?.status === "refused") {
    return (
      <div className={css.headerPictureUploadError}>
        {upload.reason === "wrong_type" ? (
          <Trans>Use a PNG, JPEG or WebP picture</Trans>
        ) : upload.reason === "too_large" ? (
          <Trans>This picture is too large. Use one under 50 MB</Trans>
        ) : (
          <Trans>We couldn't read this picture. Try another one</Trans>
        )}
      </div>
    );
  }
  return null;
}
