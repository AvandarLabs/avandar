import { StockTextSlotsContext } from "../../primitives/StockTextSlotsContext";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { ExecutionBoundaries } from "./ExecutionBoundaries";
import { ExecutionCaptions } from "./ExecutionCaptions";
import { getSchemaPlanLocalExecutionTextSlots } from "./getSchemaPlanLocalExecutionTextSlots/getSchemaPlanLocalExecutionTextSlots";
import { LocalQueryResult } from "./LocalQueryResult";
import { LocalRows } from "./LocalRows/LocalRows";
import { PlannerExchange } from "./PlannerExchange/PlannerExchange";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./SchemaPlanLocalExecution.schema";
import type { ReactNode } from "react";

/** Inputs for SchemaPlanLocalExecution. */
type Props = GraphicProps & { input: Input };

/**
 * Remote planning sends supplied copy; equality and sum run on retained rows.
 */
export function SchemaPlanLocalExecution({
  frame,
  input,
  accent,
}: Readonly<Props>): ReactNode {
  const theme = GraphicThemeHooks.useGraphicTheme();
  const slots = getSchemaPlanLocalExecutionTextSlots({
    input,
    theme,
    canvas: { width: 960, height: 600 },
  });
  return (
    <StockTextSlotsContext.Provider value={slots}>
      <g>
        <ExecutionBoundaries />
        <ExecutionCaptions input={input} frame={frame} />
        <LocalRows input={input} frame={frame} accent={accent} />
        <PlannerExchange input={input} frame={frame} accent={accent} />
        {frame >= 139 ? (
          <LocalQueryResult input={input} accent={accent} />
        ) : undefined}
      </g>
    </StockTextSlotsContext.Provider>
  );
}
