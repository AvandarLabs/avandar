import { getTextPresentationFromRun } from "../../../textMetrics/theme/getTextPresentationFromRun";
import { getStockTextLayoutFromSlot } from "../../contracts/stockTextLayout/getStockTextLayoutFromSlot";
import { useStockRawTextSlot } from "../../primitives/useStockRawTextSlot";
import type { ReactNode } from "react";

type Props = {
  slotId: string;
  x?: number;
  fill: string;
  dataFraction?: string;
  children: ReactNode;
};

function _formatIssues(
  issues: ReadonlyArray<{ item: string; slotId: string; reason: string }>,
): string {
  return issues
    .map((issue) => {
      return `${issue.item}/${issue.slotId}: ${issue.reason}`;
    })
    .join("\n");
}

/**
 * Paints one checked single-line `dose-cohort-return-paths` text element at
 * its static or animated x coordinate while preserving Classic SVG markup.
 */
export function DoseRawText({
  slotId,
  x,
  fill,
  dataFraction,
  children,
}: Readonly<Props>): ReactNode {
  const slot = useStockRawTextSlot(slotId);
  const measured = getStockTextLayoutFromSlot(slot);
  if (!measured.ok) {
    throw new Error(_formatIssues(measured.issues));
  }
  if (measured.value.profile === "classic") {
    return children;
  }
  const run = measured.value.layout.lines[0]?.run;
  const presentation = getTextPresentationFromRun({
    style: measured.value.style,
    run,
  });
  const anchorOffset =
    slot.anchor === "middle"
      ? (run?.advance ?? 0) / 2
      : slot.anchor === "end"
        ? (run?.advance ?? 0)
        : 0;
  const originX = x ?? slot.x;
  return (
    <text
      data-fraction={dataFraction}
      data-text-slot={slot.slotId}
      aria-label={slot.text}
      style={presentation.attributes}
      textAnchor="start"
      fill={fill}
    >
      {presentation.profile === "generic"
        ? presentation.spans.map((span, spanIndex) => {
            return (
              <tspan
                key={`${span.start}:${spanIndex}`}
                x={originX - anchorOffset + span.x}
                y={slot.y + span.y}
                fontFamily={span.fontFamily}
                fontWeight={span.fontWeight}
                letterSpacing={span.letterSpacing}
              >
                {span.text}
              </tspan>
            );
          })
        : null}
    </text>
  );
}
