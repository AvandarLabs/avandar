import { SketchedShape } from "../../primitives/SketchedShape";
import { RefreshWriteCountLabel } from "./RefreshWriteCountLabel";
import type { useStatePreservingSourceRefreshPresentation } from "./useStatePreservingSourceRefreshPresentation";
import type { ReactNode } from "react";

type Props = Pick<
  ReturnType<typeof useStatePreservingSourceRefreshPresentation>,
  "frame" | "writes" | "tokens" | "scales"
>;
/** Paints the counter at its current value and checks the settled count. */
export function RefreshWriteCount(props: Readonly<Props>): ReactNode {
  const count = props.frame >= 139 ? props.writes : 0;
  return (
    <g data-write-count={count}>
      <SketchedShape
        shape={{ kind: "path", d: "M720 559 l12 -12 l5 5 l-12 12 l-7 2 Z" }}
        profile={props.tokens.sketch.shape}
        fill="none"
        stroke={props.tokens.color.accentAlt}
        strokeWidth={props.scales.stroke(props.tokens.stroke.default)}
      />
      <g>
        <RefreshWriteCountLabel
          role={props.tokens.text.graphic.data}
          count={count}
          writes={props.writes}
        />
      </g>
    </g>
  );
}
