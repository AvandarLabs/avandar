import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { useCappedStroke } from "../../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import {
  PERMISSION_LINES,
  PERMISSION_SLOTS,
} from "../permissionLayout.constants";
import type { PermissionGrant } from "../getPermissionPlanFromInput";
import type { ReactNode } from "react";

type Props = {
  candidate: PermissionGrant;
  /** The height of the grant. */
  y: number;
  /** Whether its reasons, if any, already stand under it. */
  isJudged: boolean;
};

/** The dash of a stem. */
const DASH = "2 8";

/**
 * The way a grant has come from the lowest line. It is cut off under a grant
 * that does not count, where the reason stands.
 */
export function GrantStem({
  candidate: { x, reasons },
  y,
  isJudged,
}: Readonly<Props>): ReactNode {
  const { color, sketch } = GraphicThemeHooks.useGraphicTokens();
  const strokeWidth = useCappedStroke("hairline");
  const { lowest, pitch } = PERMISSION_LINES;
  const isCut = isJudged && reasons.length > 0;
  const top = y + (isCut ? pitch : PERMISSION_SLOTS.radius);
  return top < lowest ? (
    <SteadyShape
      shape={{ kind: "path", d: `M${x} ${lowest} V${top}` }}
      profile={sketch.shape}
      stroke={color.line}
      strokeWidth={strokeWidth}
      strokeDasharray={DASH}
    />
  ) : null;
}
