import { Trans, useLingui } from "@lingui/react/macro";
import { IconPhoto } from "@tabler/icons-react";
import css from "./PictureSpot.module.css";
import type { PictureUpload } from "@/views/DataPageView/pictures/PictureUploads/PictureUploads";
import type { ReactNode } from "react";

type Props = {
  onChoose: () => void;
  onRetry?: () => void;
  upload?: PictureUpload;
  unavailable?: "workspace" | "desktop";
  isLeftBehind?: boolean;
  canDrop?: boolean;
  isDropTarget?: boolean;
};

/** A place to choose a picture and see its upload state. */
export function PictureSpot({
  onChoose,
  onRetry,
  upload,
  unavailable,
  isLeftBehind,
  canDrop = true,
  isDropTarget = false,
}: Props): ReactNode {
  const { t } = useLingui();
  if (upload?.status === "working") {
    return (
      <div
        className={css.preview}
        aria-busy="true"
        aria-label={t`Adding picture`}
      >
        <img src={upload.previewAddress} alt="" />
      </div>
    );
  }
  return (
    <div className={css.container}>
      <button
        type="button"
        data-picture-spot=""
        className={css.spot}
        disabled={unavailable !== undefined}
        onClick={onChoose}
      >
        <span>
          <IconPhoto size={20} aria-hidden /> <Trans>Choose a picture</Trans>
        </span>
        <span
          className={
            !isDropTarget &&
            (upload?.status === "refused" || upload?.status === "failed")
              ? css.error
              : css.hint
          }
        >
          {unavailable === "workspace" ? (
            <Trans>
              Pictures can be added once the page is saved in a workspace.
            </Trans>
          ) : unavailable === "desktop" ? (
            <Trans>
              Add pictures in your browser. They show up here as descriptions.
            </Trans>
          ) : isDropTarget ? (
            <Trans>Drop to add</Trans>
          ) : upload?.status === "refused" ? (
            upload.reason === "wrong_type" ? (
              <Trans>Use a PNG, JPEG or WebP picture</Trans>
            ) : upload.reason === "too_large" ? (
              <Trans>This picture is too large. Use one under 50 MB</Trans>
            ) : (
              <Trans>We couldn't read this picture. Try another one</Trans>
            )
          ) : upload?.status === "failed" ? (
            <Trans>The picture was not added.</Trans>
          ) : isLeftBehind ? (
            <Trans>The picture itself was not copied. Choose it again.</Trans>
          ) : canDrop ? (
            <Trans>or drop one here</Trans>
          ) : null}
        </span>
      </button>
      {upload?.status === "failed" && onRetry && (
        <button type="button" className={css.retry} onClick={onRetry}>
          <Trans>Try again</Trans>
        </button>
      )}
    </div>
  );
}
