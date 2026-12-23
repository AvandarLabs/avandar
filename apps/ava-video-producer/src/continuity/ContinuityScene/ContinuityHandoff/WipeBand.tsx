import { getWipeBandBounds } from "../../../motion-components/getSceneTransitionStyle";
import { useVideoTokens } from "../../../videoTheme/videoThemeHelpers";
import { CONTINUITY_STAGE } from "../../continuityStage";
import css from "./ContinuityHandoff.module.css";
import type { ReactNode } from "react";

type Props = {
  band: { width: number };
  /** The wipe's eased progress, which also places the seam under the band. */
  progress: number;
};
/** A theme colour without its alpha. Themes write alpha as `#rrggbbaa`. */
function _getOpaqueColor(color: string): string {
  return color.length === 9 ? color.slice(0, 7) : color;
}
/** The opaque band that hides a wipe's seam on its way across the stage. */
export function WipeBand({ band, progress }: Readonly<Props>): ReactNode {
  const { ground } = useVideoTokens().color;
  const { left } = getWipeBandBounds({
    progress,
    band,
    width: CONTINUITY_STAGE.width,
  });
  return (
    <div
      className={css.continuityHandoffBand}
      style={{
        left,
        width: band.width,
        backgroundColor: _getOpaqueColor(ground),
      }}
      data-wipe-band
    />
  );
}
