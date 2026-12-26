import { useCappedStroke } from "../../primitives/useCappedStroke/useCappedStroke";
import { useQuietLineColor } from "../../primitives/useQuietLineColor/useQuietLineColor";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { DETAIL_CUES } from "./detailCues.constants";
import { GrowingLine } from "./GrowingLine";
import { makeDetailPathFromIndices } from "./makeDetailPathFromIndices";
import { useCueProgress } from "./useCueProgress";
import type { Input } from "./GeometryDetailBudget.schema";
import type { ReactNode } from "react";

type Props = Pick<Input, "vertices"> & {
  frame: number;
  accent: string;
  /** How far it has stepped back behind the result, from 0 to 1. */
  paled: number;
};

/** The original line, drawn from its first point on. */
export function OriginalTrace({
  vertices,
  frame,
  accent,
  paled,
}: Readonly<Props>): ReactNode {
  const { atomic } = GraphicThemeHooks.useGraphicTheme();
  const quiet = useQuietLineColor({ accent, on: "ground" });
  const width = useCappedStroke("default");
  const progress = useCueProgress({
    frame,
    cue: DETAIL_CUES.original,
    last: DETAIL_CUES.originalWhole,
    step: "drawOn",
  });
  const indices = [...vertices.keys()];
  return (
    <g data-original-trace="all" opacity={1 - paled * atomic.opacity["70"]}>
      <GrowingLine
        d={makeDetailPathFromIndices({ vertices, indices })}
        progress={progress}
        color={quiet}
        width={width}
      />
    </g>
  );
}
