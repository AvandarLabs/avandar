import { getWipeBandBounds } from "../../../motion-components/getSceneTransitionStyle";
import { CONTINUITY_STAGE } from "../../continuityStage";
import css from "./ContinuityHandoff.module.css";
import type { ReactNode } from "react";

type Props = {
  band: { width: number };
  /** The wipe's eased progress, which also places the seam under the band. */
  progress: number;
};
/** The opaque band that hides a wipe's seam on its way across the stage. */
export function WipeBand({ band, progress }: Readonly<Props>): ReactNode {
  const { left } = getWipeBandBounds({
    progress,
    band,
    width: CONTINUITY_STAGE.width,
  });
  return (
    <div
      className={css.continuityHandoffBand}
      style={{ left, width: band.width }}
      data-wipe-band
    />
  );
}
