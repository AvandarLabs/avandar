import { getArmPathFromShoulder } from "../../primitives/PersonGlyph/getArmPathFromShoulder/getArmPathFromShoulder";
import { PersonGlyph } from "../../primitives/PersonGlyph/PersonGlyph";
import { SteadyShape } from "../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { TRANSFER_LAYOUT } from "./PortableWorkTransfer.constants";
import type { TransferScene } from "./getTransferSceneFromFrame";
import type { ReactNode } from "react";

/** Inputs for TransferOwner. */
type Props = { scene: TransferScene };

/** Where the first row of cards starts. */
const ROW_TOP = TRANSFER_LAYOUT.row.top;
/** The size the owner is drawn at. */
const SIZE = 48;

/** Lifts the forearm off the card's edge, so it runs between two rows. */
const FOREARM_LIFT = 3;

/** The person, whose hand holds the copy it moves or the folio's handle. */
export function TransferOwner({ scene }: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const { hand, owner } = scene;
  const forearmY = hand.y - FOREARM_LIFT;
  // Back under the owner before the first row, then down between the cards.
  const upperArm = getArmPathFromShoulder({
    shoulder: owner,
    hand: { x: owner.x, y: Math.min(forearmY, ROW_TOP - FOREARM_LIFT) },
    size: SIZE,
    side: "left",
  });
  return (
    <g>
      <PersonGlyph
        x={owner.x}
        y={owner.y}
        size={SIZE}
        role="worker"
        color={tokens.color.highlight}
        omittedArms="left"
      />
      <SteadyShape
        shape={{
          kind: "path",
          d: `${upperArm} V${forearmY} L${hand.x} ${hand.y}`,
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
