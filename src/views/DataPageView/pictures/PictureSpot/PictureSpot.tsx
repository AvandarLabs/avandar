import { Trans } from "@lingui/react/macro";
import { IconPhoto } from "@tabler/icons-react";
import css from "./PictureSpot.module.css";
import { PictureSpotHint } from "./PictureSpotHint";
import { PictureSpotPreview } from "./PictureSpotPreview/PictureSpotPreview";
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
export function PictureSpot(props: Props): ReactNode {
  const { upload, unavailable, onChoose, onRetry, ...pictureSpotHint } = props;
  if (upload?.status === "working") {
    return <PictureSpotPreview address={upload.previewAddress} />;
  }
  const hasError =
    !pictureSpotHint.isDropTarget &&
    (upload?.status === "refused" || upload?.status === "failed");
  return (
    <div className={css.pictureSpot}>
      <button
        type="button"
        data-picture-spot=""
        className={css.pictureSpotButton}
        disabled={unavailable !== undefined}
        onClick={onChoose}
      >
        <span>
          <IconPhoto size={20} aria-hidden /> <Trans>Choose a picture</Trans>
        </span>
        <span className={hasError ? css.pictureSpotError : css.pictureSpotHint}>
          <PictureSpotHint
            {...pictureSpotHint}
            upload={upload}
            unavailable={unavailable}
          />
        </span>
      </button>
      {upload?.status === "failed" && onRetry ? (
        <button
          type="button"
          className={css.pictureSpotRetry}
          onClick={onRetry}
        >
          <Trans>Try again</Trans>
        </button>
      ) : null}
    </div>
  );
}
