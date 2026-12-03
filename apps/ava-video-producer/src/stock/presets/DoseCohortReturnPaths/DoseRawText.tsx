import { getTextPresentationFromRun } from "../../../textMetrics/theme/getTextPresentationFromRun";
import { getStockTextLayoutFromSlot } from "../../contracts/stockTextLayout/getStockTextLayoutFromSlot";
import { useStockRawTextSlot } from "../../primitives/useStockRawTextSlot";
import type { SingleLineTextSlot } from "../../contracts/stockTextLayout/stockTextLayout.types";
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

function _getOriginX(
  slot: SingleLineTextSlot,
  x: number | undefined,
  advance: number,
): number {
  const offset =
    slot.anchor === "middle"
      ? advance / 2
      : slot.anchor === "end"
        ? advance
        : 0;
  return (x ?? slot.x) - offset;
}

type GenericRawSpan = Readonly<{
  start: number;
  x: number;
  y: number;
  fontFamily: string;
  fontWeight: number;
  letterSpacing: number;
  text: string;
}>;

type GenericRawPresentation = Readonly<{
  attributes: Record<string, string | number | undefined>;
  originX: number;
  spans: readonly GenericRawSpan[];
}>;

function _getGenericPresentation(
  slot: SingleLineTextSlot,
  x: number | undefined,
): GenericRawPresentation | undefined {
  const measured = getStockTextLayoutFromSlot(slot);
  if (!measured.ok) {
    throw new Error(_formatIssues(measured.issues));
  }
  if (measured.value.profile === "classic") {
    return undefined;
  }
  const run = measured.value.layout.lines[0]?.run;
  const presentation = getTextPresentationFromRun({
    style: measured.value.style,
    run,
  });
  return {
    attributes: presentation.attributes,
    originX: _getOriginX(slot, x, run?.advance ?? 0),
    spans: presentation.profile === "generic" ? presentation.spans : [],
  };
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
  const generic = _getGenericPresentation(slot, x);
  if (!generic) {
    return children;
  }
  return (
    <text
      data-fraction={dataFraction}
      data-text-slot={slot.slotId}
      aria-label={slot.text}
      style={generic.attributes}
      textAnchor="start"
      fill={fill}
    >
      {generic.spans.map((span, spanIndex) => {
        return (
          <tspan
            key={`${span.start}:${spanIndex}`}
            x={generic.originX + span.x}
            y={slot.y + span.y}
            fontFamily={span.fontFamily}
            fontWeight={span.fontWeight}
            letterSpacing={span.letterSpacing}
          >
            {span.text}
          </tspan>
        );
      })}
    </text>
  );
}
