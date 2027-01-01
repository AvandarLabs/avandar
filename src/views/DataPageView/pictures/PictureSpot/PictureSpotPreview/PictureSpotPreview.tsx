import { useLingui } from "@lingui/react/macro";
import css from "./PictureSpotPreview.module.css";
import type { ReactNode } from "react";

type Props = { address: string };

/** Shows the temporary image in PictureSpot while the upload finishes. */
export function PictureSpotPreview({ address }: Readonly<Props>): ReactNode {
  const { t } = useLingui();
  return (
    <div
      className={css.pictureSpotPreview}
      data-picture-preview=""
      aria-busy="true"
      aria-label={t`Adding picture`}
    >
      <img src={address} alt="" />
    </div>
  );
}
