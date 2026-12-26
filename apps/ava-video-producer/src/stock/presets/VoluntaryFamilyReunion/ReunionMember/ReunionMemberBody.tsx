import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { useCappedStroke } from "../../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { REUNION_PLACES } from "../reunionPlaces.constants";
import type { ReunionPose } from "../useReunionPose";
import type { ReactNode } from "react";

type Props = { pose: ReunionPose; accent: string };

const y = REUNION_PLACES.person;

/** The head, the body and the legs, and where the head looks. */
export function ReunionMemberBody({
  pose: { x, stride, side, greeting },
  accent,
}: Readonly<Props>): ReactNode {
  const { sketch } = GraphicThemeHooks.useGraphicTokens();
  const emphasis = useCappedStroke("emphasis");
  const usual = useCappedStroke("default");
  const reach = 12 + stride;
  const outline = { profile: sketch.shape, stroke: accent };
  return (
    <>
      <g data-head>
        <SteadyShape
          {...outline}
          shape={{ kind: "circle", cx: x, cy: y - 52, r: 8 }}
          strokeWidth={emphasis}
        />
      </g>
      <SteadyShape
        {...outline}
        shape={{
          kind: "path",
          d: `M${x} ${y - 42} V${y - 18} M${x} ${y - 18} L${x - reach} ${y + 7} M${x} ${y - 18} L${x + reach} ${y + 7}`,
        }}
        strokeWidth={emphasis}
        strokeLinecap="round"
      />
      <g data-facing>
        <SteadyShape
          {...outline}
          shape={{
            kind: "path",
            d: `M${x} ${y - 52} L${x + side * 9 * greeting} ${y - 52}`,
          }}
          strokeWidth={usual}
        />
      </g>
    </>
  );
}
