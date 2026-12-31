import { Trans, useLingui } from "@lingui/react/macro";
import { IconPhoto } from "@tabler/icons-react";
import css from "./PictureSpot.module.css";
import { PictureSpotHint } from "./PictureSpotHint";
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

function _workingPreview({
  previewAddress,
  label,
}: {
  previewAddress: string;
  label: string;
}): ReactNode {
  return (
    <div
      className={css.preview}
      data-picture-preview=""
      aria-busy="true"
      aria-label={label}
    >
      <img src={previewAddress} alt="" />
    </div>
  );
}

/** A place to choose a picture and see its upload state. */
export function PictureSpot(props: Props): ReactNode {
  const { t } = useLingui();
  const { upload, unavailable, onChoose, onRetry, ...hint } = props;
  if (upload?.status === "working") {
    return _workingPreview({
      previewAddress: upload.previewAddress,
      label: t`Adding picture`,
    });
  }
  const hasError =
    !hint.isDropTarget &&
    (upload?.status === "refused" || upload?.status === "failed");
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
        <span className={hasError ? css.error : css.hint}>
          <PictureSpotHint
            {...hint}
            upload={upload}
            unavailable={unavailable}
          />
        </span>
      </button>
      {upload?.status === "failed" && onRetry ? (
        <button type="button" className={css.retry} onClick={onRetry}>
          <Trans>Try again</Trans>
        </button>
      ) : null}
    </div>
  );
}
