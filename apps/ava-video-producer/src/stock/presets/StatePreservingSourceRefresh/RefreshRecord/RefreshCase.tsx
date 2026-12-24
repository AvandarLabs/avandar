import { SteadyRect } from "../../../primitives/SteadyShape/SteadyRect";
import { useCappedStroke } from "../../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { REFRESH_CASE, REFRESH_ROW } from "../refreshLayout.constants";
import { RefreshPencil } from "../RefreshPencil";
import { HumanOwnedRecordFields } from "./HumanOwnedRecordFields";
import { RefreshCaseWords } from "./RefreshCaseWords";
import type { RefreshStep } from "../getRefreshPlanFromInput";
import type { Input } from "../StatePreservingSourceRefresh.schema";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  step: RefreshStep;
  accent: string;
  /** Whether the source's words have replaced the old ones. */
  isApplied: boolean;
};

/** The pencil of a counted case, across from its name. */
const PENCIL = { x: 566, y: 38 };

/**
 * An existing case: the source's words on the left, people's on the right.
 * Only the left side ever changes, and all at once.
 */
export function RefreshCase({
  input,
  step,
  accent,
  isApplied,
}: Readonly<Props>): ReactNode {
  const { color } = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const strokeWidth = useCappedStroke("hairline");
  const { record, index, source, kind } = step;
  const top = REFRESH_ROW.top + index * REFRESH_ROW.pitch;
  const label = (isApplied ? source?.label : undefined) ?? record.label;
  const isCounted = input.showWriteCount && isApplied && kind !== "same";
  return (
    <g
      data-record-row={record.id}
      data-label={label}
      data-status={record.status}
      data-assignee={record.assignee}
      data-missing={isApplied && kind === "missing"}
    >
      <SteadyRect
        data-case-shell={record.id}
        x={REFRESH_CASE.left}
        y={top}
        width={REFRESH_CASE.width}
        height={REFRESH_ROW.height}
        rx={scales.corner(6)}
        fill={color.surface}
        stroke={color.line}
        strokeWidth={strokeWidth}
      />
      <RefreshCaseWords {...{ input, step, isApplied }} />
      {isCounted ? (
        <g data-counted={record.id}>
          <RefreshPencil x={PENCIL.x} y={top + PENCIL.y} />
        </g>
      ) : null}
      <HumanOwnedRecordFields {...{ record, index, accent, top }} />
    </g>
  );
}
