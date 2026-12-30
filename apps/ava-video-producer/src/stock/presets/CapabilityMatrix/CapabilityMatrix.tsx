import { CapabilityFocus } from "./CapabilityFocus";
import { CapabilityGrid } from "./CapabilityGrid";
import { CapabilityLegend } from "./CapabilityLegend";
import { CapabilityRow } from "./CapabilityRow";
import { CapabilityTick } from "./CapabilityTick";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./CapabilityMatrix.schema";
import type { ReactNode } from "react";
/** Frame-controlled categorical matrix with complete authored content. */
export type Props = GraphicProps & { input: Input };
/**
 * A table of independent states. The empty table and the key to its marks come
 * first, then a tick beside the table stops at each row as it appears whole,
 * and at last the frame of the authored focus.
 */
export function CapabilityMatrix({
  frame,
  accent,
  input,
}: Readonly<Props>): ReactNode {
  return (
    <g>
      <CapabilityGrid frame={frame} input={input} />
      {input.capabilities.map((row, index) => {
        return <CapabilityRow key={row.id} {...{ row, index, input, frame }} />;
      })}
      <CapabilityTick
        frame={frame}
        numRows={input.capabilities.length}
        accent={accent}
      />
      <CapabilityFocus frame={frame} input={input} accent={accent} />
      <CapabilityLegend frame={frame} input={input} />
    </g>
  );
}
