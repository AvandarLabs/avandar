import { useLingui } from "@lingui/react/macro";
import css from "./PictureBlockUploadError.module.css";
import type { PictureUpload } from "@/views/DataPageView/pictures/PictureUploads/PictureUploads";
import type { ReactNode } from "react";

type Props = { upload: PictureUpload | undefined; onRetry: () => void };

/** Shows replacement errors below the picture frame in PictureBlockContent. */
export function PictureBlockUploadError({ upload, onRetry }: Props): ReactNode {
  const { t } = useLingui();
  if (upload?.status === "failed") {
    return (
      <div className={css.pictureBlockUploadError}>
        <span>{t`The picture was not added.`}</span>{" "}
        <button type="button" onClick={onRetry}>{t`Try again`}</button>
      </div>
    );
  }
  if (upload?.status === "refused") {
    return (
      <div className={css.pictureBlockUploadError}>
        {upload.reason === "wrong_type"
          ? t`Use a PNG, JPEG or WebP picture`
          : upload.reason === "too_large"
            ? t`This picture is too large. Use one under 50 MB`
            : t`We couldn't read this picture. Try another one`}
      </div>
    );
  }
  return null;
}
