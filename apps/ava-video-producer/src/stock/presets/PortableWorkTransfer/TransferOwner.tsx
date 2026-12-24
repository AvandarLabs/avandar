import { PersonGlyph } from "../../primitives/PersonGlyph/PersonGlyph";
import { SteadyShape } from "../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { TransferScene } from "./getTransferSceneFromFrame";
import type { ReactNode } from "react";

/** Inputs for TransferOwner. */
type Props = { scene: TransferScene };

/** Lifts the forearm off the card's edge, so it runs between two rows. */
const FOREARM_LIFT = 3;

/** The person, whose hand holds the copy it moves or the folio's handle. */
export function TransferOwner({ scene }: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const { hand, owner } = scene;
  const elbowY = hand.y - FOREARM_LIFT;
  return (
    <g>
      <PersonGlyph
        x={owner.x}
        y={owner.y}
        role="worker"
        color={tokens.color.highlight}
        omittedArms="right"
      />
      <SteadyShape
        shape={{
          kind: "path",
          d: `M${owner.x} ${owner.y} V${elbowY} L${hand.x} ${hand.y}`,
        }}
        profile={tokens.sketch.shape}
        data-owner-arm="true"
        fill="none"
        stroke={tokens.color.highlight}
        strokeWidth={scales.stroke(tokens.stroke.emphasis)}
      />
      <circle
        data-owner-hand="true"
        data-hand-contact={hand.contactId}
        cx={hand.x}
        cy={hand.y}
        r={5}
        fill={tokens.color.highlight}
      />
    </g>
  );
}
