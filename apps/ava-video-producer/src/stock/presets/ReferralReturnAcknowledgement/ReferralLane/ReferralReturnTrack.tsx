import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { REFERRAL_PLACES } from "../getReferralLaneStateFromFrame";
import { REFERRAL_MESSAGE } from "./referralMessage.constants";
import type { ReactNode } from "react";

type Props = { id: string; y: number };

/** The arrow and the track stop short of a message at either end. */
const GAP = 7;

/**
 * The quiet way back under a person's own way out: a track that points at the
 * referring service, and there an open pocket in the size of one message. An
 * empty pocket says that nothing has come back.
 */
export function ReferralReturnTrack({ id, y }: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const { width, height } = REFERRAL_MESSAGE;
  const { dockX, launchX } = REFERRAL_PLACES;
  const arrowX = dockX + width + GAP;
  // The pocket stands just around the message, and its sides end in it.
  const [wallX, half] = [dockX - 2.5, height / 2 - 0.5];
  const line = {
    profile: tokens.sketch.shape,
    strokeWidth: Math.min(scales.stroke(tokens.stroke.hairline), 2.5),
  };
  return (
    <>
      <g data-return-track={id}>
        <SteadyShape
          {...line}
          shape={{
            kind: "path",
            d: `M${arrowX} ${y} H${launchX}`,
          }}
          stroke={tokens.color.line}
        />
        <SteadyShape
          {...line}
          shape={{
            kind: "path",
            d: `M${arrowX + 5} ${y - 4} L${arrowX} ${y} L${arrowX + 5} ${y + 4}`,
          }}
          stroke={tokens.color.inactive}
        />
      </g>
      <g data-return-track={id} data-return-pocket={id}>
        <SteadyShape
          {...line}
          shape={{
            kind: "path",
            d: `M${dockX + width} ${y - half} H${wallX} V${y + half} H${dockX + width}`,
          }}
          stroke={tokens.color.inactive}
        />
      </g>
    </>
  );
}
