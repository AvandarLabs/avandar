import { PaintedFitText } from "../../primitives/FitText/PaintedFitText/PaintedFitText";
import { getPaintedWidthFromLayout } from "../../primitives/LabelInRoom/getPaintedWidthFromLayout";
import { useLabelInRoom } from "../../primitives/LabelInRoom/useLabelInRoom";
import { SteadyShape } from "../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { useClinicLine } from "./useClinicLine";
import type { SitePlace } from "./getClinicLayoutFromInput";
import type { Input } from "./MobileClinicRelocation.schema";
import type { ReactNode } from "react";

type Props = {
  site: Input["sites"][number];
  index: number;
  place: SitePlace;
  accent: string;
};

const PIN_RADIUS = 9;
/** The part of the picture that names may stand in. */
const MAP = { left: 50, right: 480 };
/** From a pin to the baseline of its name, past the clinic parked on it. */
const NAME = { rise: 55, drop: 47, depth: 8 };

/**
 * One site: its pin on the road and its name right over or under it, past the
 * open clinic. A name near the edge of the map moves in just as far as it has
 * to.
 */
export function ClinicSite({
  site: { id, label },
  index,
  place: { x, y, isNameAbove },
  accent,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const pinLine = useClinicLine("pin");
  const baseline = isNameAbove ? y - NAME.rise : y + NAME.drop;
  const fitted = useLabelInRoom({
    text: label,
    x: (MAP.left + MAP.right) / 2,
    y: baseline,
    width: MAP.right - MAP.left,
    anchor: "middle",
    fontSize: 12,
    maxLines: 1,
    bottom: baseline + NAME.depth,
    fit: {
      slotId: `sites.${index}.label`,
      fieldPath: ["sites", index, "label"],
    },
  });
  const reach = fitted ? getPaintedWidthFromLayout(fitted) / 2 : 0;
  const [first, last] = [MAP.left + reach, MAP.right - reach];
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
        position={{ x: Math.min(last, Math.max(first, x)), y: baseline }}
      />
    </g>
  );
}
