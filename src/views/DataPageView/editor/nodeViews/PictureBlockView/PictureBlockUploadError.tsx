import { useLingui } from "@lingui/react/macro";
import css from "./PictureBlockView.module.css";
import type { PictureUpload } from "@/views/DataPageView/pictures/PictureUploads/PictureUploads";
import type { ReactNode } from "react";

type Props = { upload: PictureUpload | undefined; onRetry: () => void };

/** Shows a replacement failure next to the current picture in PictureBlockFrame. */
export function PictureBlockUploadError({ upload, onRetry }: Props): ReactNode {
  const { t } = useLingui();
  if (upload?.status === "failed") {
    return (
      <div className={css.error}>
        <span>{t`The picture was not added.`}</span>{" "}
        <button type="button" onClick={onRetry}>{t`Try again`}</button>
      </div>
    );
  }
  if (upload?.status === "refused") {
    return (
      <div className={css.error}>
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
