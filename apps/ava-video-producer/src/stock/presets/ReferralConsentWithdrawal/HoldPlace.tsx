import { SteadyShape } from "../../primitives/SteadyShape/SteadyShape";
import { useCappedStroke } from "../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { CARD, getRowTop } from "./consentLayout.constants";
import type { ContactPose } from "./useConsentScene";
import type { ReactNode } from "react";

type Props = { contact: ContactPose };

/** The corner that sticks out from under a card in its place. */
const CORNER = { reach: 8, width: 5, length: 24 };

/**
 * The place a stopped contact is set aside in: two corners at the far end of
 * its row. It is there from the moment its permission is withdrawn.
 */
export function HoldPlace({
  contact: { contact, index, slip },
}: Readonly<Props>): ReactNode {
  const { color, sketch } = GraphicThemeHooks.useGraphicTokens();
  const strokeWidth = useCappedStroke("default");
  const right = CARD.heldX + CARD.width + CORNER.reach;
  const top = getRowTop(index);
  const bottom = top + CARD.height;
  return slip.isWithdrawn ? (
    <g data-tray={contact.id}>
      <SteadyShape
        shape={{
          kind: "path",
          d: `M${right - CORNER.width} ${top} H${right} V${top + CORNER.length} M${right} ${bottom - CORNER.length} V${bottom} H${right - CORNER.width}`,
        }}
        profile={sketch.shape}
        stroke={color.highlight}
        strokeWidth={strokeWidth}
      />
    </g>
  ) : undefined;
}
