import { SketchedShape } from "../../../primitives/SketchedShape";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { ReactNode } from "react";

type Props = {
  /** Unique on the page. */
  id: string;
  /** The line it uncovers. */
  path: string;
  /** How much of the line is shown, from 0 to 1. */
  reach: number;
};

/** The luminance that uncovers the line. It is never painted. */
const MASK_SHOWN = "white";
/** Wide enough to uncover the heaviest line, drawn by hand or not. */
const MASK_WIDTH = 12;
/** The stage, which the line never leaves. */
const STAGE = { x: 0, y: 0, width: 960, height: 600 };

/** Uncovers the dashed line of `StoppedAttemptLine` from its start. */
export function AttemptLineMask({
  id,
  path,
  reach,
}: Readonly<Props>): ReactNode {
  const { sketch } = GraphicThemeHooks.useGraphicTokens();
  return (
    <mask id={id} maskUnits="userSpaceOnUse" {...STAGE}>
      <SketchedShape
        shape={{ kind: "path", d: path }}
        // The cover stays smooth, however rough the line under it is.
        profile={{ ...sketch.shape, roughness: 0 }}
        fill="none"
        stroke={MASK_SHOWN}
        strokeWidth={MASK_WIDTH}
        pathLength={1}
        strokeDasharray={`${reach} 1`}
      />
    </mask>
  );
}
