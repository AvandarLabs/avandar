import { PaintedFitText } from "../../primitives/FitText/PaintedFitText/PaintedFitText";
import { getLastBaselineRise } from "../../primitives/LabelInRoom/getLastBaselineRise";
import { getPaintedWidthFromLayout } from "../../primitives/LabelInRoom/getPaintedWidthFromLayout";
import { SteadyShape } from "../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { useClinicLabel } from "./ClinicText/useClinicLabel";
import { getSiteNameRoom } from "./getSiteNameRoom";
import { useClinicLine } from "./useClinicLine";
import type { FitTextSize } from "../../primitives/FitText/wrapTextToLines";
import type { SitePlace } from "./getSitePlacesFromSites";
import type { Input } from "./MobileClinicRelocation.schema";
import type { ReactNode } from "react";

type Props = {
  site: Input["sites"][number];
  index: number;
  place: SitePlace;
  /** The size of the names of both sites. */
  nameSize: FitTextSize;
  accent: string;
};

const PIN_RADIUS = 9;

/**
 * One site: its pin on the road and its name right over or under it, past the
 * open clinic. A name near the edge of its column moves in just as far as it
 * has to.
 */
export function ClinicSite({
  site: { id, label },
  index,
  place: { x, y, name },
  nameSize: fontSize,
  accent,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const pinLine = useClinicLine("pin");
  const room = getSiteNameRoom({ label, index, place: name, fontSize });
  const fitted = useClinicLabel(room);
  const reach = fitted ? getPaintedWidthFromLayout(fitted) / 2 : 0;
  const rise = fitted ? getLastBaselineRise(fitted) : 0;
  const [first, last] = [name.left + reach, name.right - reach];
  return (
    <g>
      <g data-site-id={id}>
        <SteadyShape
          shape={{ kind: "circle", cx: x, cy: y, r: PIN_RADIUS }}
          profile={tokens.sketch.shape}
          fill={tokens.color.surface}
          stroke={accent}
          strokeWidth={pinLine}
        />
      </g>
      <PaintedFitText
        fitted={fitted}
        position={{
          x: Math.min(last, Math.max(first, x)),
          y: name.isAbove ? name.baseline - rise : room.y,
        }}
      />
    </g>
  );
}
