import { CueFadeIn } from "../../../primitives/CueFadeIn/CueFadeIn";
import { useLabelStacks } from "../../../primitives/useLabelStacks/useLabelStacks";
import { SHADE_PLACES } from "../getShadeLayoutFromInput";
import { SHADE_CUES } from "../shadeCues.constants";
import { ShadeHead } from "./ShadeHead";
import type { Input } from "../StreetShadeInstallation.schema";
import type { ReactNode } from "react";

type Props = { input: Input; frame: number };

const { amounts, panel } = SHADE_PLACES;
/** Where the last line of every head may end. */
const BOTTOM = panel.rows - 2;
/** The heads from left to right, and the frame each one is needed on. */
const HEADS = [
  { role: "existing", cue: 0 },
  { role: "added", cue: SHADE_CUES.sites },
  { role: "shaded", cue: SHADE_CUES.amounts },
  { role: "unshaded", cue: SHADE_CUES.amounts },
] as const;

/**
 * What the four amounts of every site are, and their unit. The first two also
 * show how that shade is drawn on the bars.
 */
export function ShadeHeads({
  input: { copy, decision },
  frame,
}: Readonly<Props>): ReactNode {
  const { width, x, step } = amounts;
  const stacks = HEADS.map(({ role }) => {
    const rows = [[copy[role]], [copy.unit]];
    return { rows, width, y: panel.heads, bottom: BOTTOM };
  });
  const rooms = useLabelStacks(stacks);
  const patterns = { existing: "existing", added: decision.stage } as const;
  return HEADS.map(({ role, cue }, column) => {
    const last = cue + SHADE_CUES.settled - SHADE_CUES.total;
    return (
      <CueFadeIn key={role} {...{ frame, cue, last }} step="press">
        <ShadeHead
          {...{ copy, role }}
          pattern={
            role === "existing" || role === "added" ? patterns[role] : undefined
          }
          rooms={rooms[column]}
          x={x + column * step}
          bottom={BOTTOM}
        />
      </CueFadeIn>
    );
  });
}
