import { SketchedShape } from "../../../../primitives/SketchedShape";
import { LocalExecutionRowCells } from "./LocalExecutionRowCells";
import type { getLocalExecutionRowLayout } from "./getLocalExecutionRowLayout";
import type { ReactNode } from "react";

type Props = Pick<
  ReturnType<typeof getLocalExecutionRowLayout>,
  "input" | "row" | "index" | "tokens" | "scales"
>;
/** Render the local execution row values. */
export function LocalExecutionRowValues({
  input,
  row,
  index,
  tokens,
  scales,
}: Readonly<Props>): ReactNode {
  return (
    <>
      {input.showRows ? (
        <LocalExecutionRowCells row={row} index={index} />
      ) : (
        <SketchedShape
          shape={{
            kind: "path",
            d: `M60 ${359 + index * 32} h130 M310 ${359 + index * 32} h70`,
          }}
          profile={tokens.sketch.shape}
          data-hidden-cells={row.id}
          stroke={tokens.color.inactive}
          strokeWidth={scales.stroke(tokens.stroke.heavy)}
        />
      )}
    </>
  );
}
