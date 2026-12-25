import { SteadyShape } from "../../primitives/SteadyShape/SteadyShape";
import { useCappedStroke } from "../../primitives/useCappedStroke/useCappedStroke";
import { useQuietLineColor } from "../../primitives/useQuietLineColor/useQuietLineColor";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { CARD, getRowMiddle, SLIP } from "./consentLayout.constants";
import { PermissionKey } from "./PermissionKey";
import type { ContactPose, SlipPose } from "./useConsentScene";
import type { ReactNode } from "react";

type Props = {
  slip: SlipPose;
  /** The contacts that hang on the permission. */
  contacts: readonly ContactPose[];
};

/** Where a link meets a card. */
type LinkEnd = { id: string; x: number; y: number };

const SLIP_EDGE = SLIP.x + SLIP.width;
/** Every permission runs down its own lane between the two columns. */
const LANES = { from: 9, step: 9 };
/** How far beside the middle a link enters the row of another permission. */
const SIDE_ENTRY = 22;

/** The height at which a link meets a contact, clear of that row's own link. */
function _getEntryHeight({
  slip,
  contact,
}: Readonly<{ slip: SlipPose; contact: ContactPose }>): number {
  const middle = getRowMiddle(contact.index);
  if (slip.index === contact.index) {
    return middle;
  }
  return slip.index < contact.index ? middle - SIDE_ENTRY : middle + SIDE_ENTRY;
}

/** The way from a slip to a contact: straight across, or through its lane. */
function _getLinkPath({
  slip,
  end,
}: Readonly<{ slip: SlipPose; end: LinkEnd }>): string {
  const y = getRowMiddle(slip.index);
  const start = `M${SLIP_EDGE} ${y}`;
  const laneX = SLIP_EDGE + LANES.from + slip.index * LANES.step;
  return end.y === y
    ? `${start} H${end.x}`
    : `${start} H${laneX} V${end.y} H${end.x}`;
}

/**
 * The one line from a permission slip to each contact that needs it, with the
 * permission's key at every end. It takes the color of the slip's turned face
 * and follows a contact that is set aside.
 */
export function PermissionLink({ slip, contacts }: Readonly<Props>): ReactNode {
  const { color, sketch } = GraphicThemeHooks.useGraphicTokens();
  const quiet = useQuietLineColor({ accent: color.highlight, on: "ground" });
  const strokeWidth = useCappedStroke("default");
  const ink = slip.isWithdrawn ? color.highlight : quiet;
  const start = { id: "slip", x: SLIP_EDGE, y: getRowMiddle(slip.index) };
  const ends: LinkEnd[] = contacts.map((contact) => {
    return {
      id: contact.contact.id,
      x: contact.x,
      y: _getEntryHeight({ slip, contact }),
    };
  });
  const { id } = slip.permission;
  return (
    <g data-link={id}>
      {ends.map((end) => {
        return (
          <SteadyShape
            key={end.id}
            shape={{ kind: "path", d: _getLinkPath({ slip, end }) }}
            profile={sketch.shape}
            stroke={ink}
            strokeWidth={strokeWidth}
          />
        );
      })}
      {[start, ...ends].map((end) => {
        return (
          <PermissionKey
            key={end.id}
            permissionId={id}
            index={slip.index}
            x={end.x}
            y={end.y}
            color={ink}
          />
        );
      })}
    </g>
  );
}
