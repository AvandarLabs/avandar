import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { useCappedStroke } from "../../../primitives/useCappedStroke/useCappedStroke";
import { useQuietLineColor } from "../../../primitives/useQuietLineColor/useQuietLineColor";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { Division } from "../gridScheduleHelpers";
import type { ReactNode } from "react";

type Props = {
  division: Division;
  /** Where it starts, and how far it goes along its division. */
  x: number;
  y: number;
  length: number;
  progress: number;
  strength: number;
  accent: string;
};

/** A line as it is printed on the page, and the trace that follows it. */
export function EvidenceLine({
  division,
  x,
  y,
  length,
  progress,
  strength,
  accent,
}: Readonly<Props>): ReactNode {
  const { sketch } = GraphicThemeHooks.useGraphicTokens();
  const quietColor = useQuietLineColor({ accent, on: "surface" });
  const strokeWidth = useCappedStroke("hairline");
  const getShape = (reach: number) => {
    return {
      kind: "line" as const,
      x1: x,
      y1: y,
      x2: division === "rows" ? x + reach : x,
      y2: division === "columns" ? y + reach : y,
    };
  };
  const line = { profile: sketch.shape, strokeWidth, fill: "none" };
  return (
    <g data-evidence={division}>
      <SteadyShape {...line} shape={getShape(length)} stroke={quietColor} />
      {progress > 0 ? (
        <g data-trace={division} opacity={strength}>
          <SteadyShape
            {...line}
            shape={getShape(length * progress)}
            stroke={accent}
          />
        </g>
      ) : undefined}
    </g>
  );
}
