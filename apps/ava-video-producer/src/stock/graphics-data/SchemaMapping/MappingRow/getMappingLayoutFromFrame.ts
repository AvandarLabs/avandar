import {
  FIRST_ROW_Y,
  HIGHLIGHT_CUE,
  HIGHLIGHT_STEP,
  PANEL_WIDTH,
  ROW_STEP,
  THREE_ROW_HIGHLIGHT_STEP,
  TRACE_DURATION,
  TRACE_OFFSET,
} from "../SchemaMapping.constants";
import type {
  GetMappingRowYStateOptions,
  GetMappingRowYStateResult,
} from "./MappingRow.types";

/**
 * The layout and trace clock for one mapping row at a frame, for
 * `MappingRow` to draw its source field, its trace and its target field
 * from the same highlight, trace and contact frames. A three-row mapping
 * highlights on a compressed step so its last trace seats by f77.
 */
export function getMappingLayoutFromFrame({
  numMappings,
  index,
  frame,
  accent,
  left,
  tokens,
  motion,
}: Readonly<GetMappingRowYStateOptions>): GetMappingRowYStateResult {
  const y = FIRST_ROW_Y + index * ROW_STEP;
  const color = index % 2 ? tokens.color.accentAlt : accent;
  const sourceX = left + PANEL_WIDTH;
  const step = numMappings === 3 ? THREE_ROW_HIGHLIGHT_STEP : HIGHLIGHT_STEP;
  const highlightAt = HIGHLIGHT_CUE + index * step;
  const traceAt = highlightAt + TRACE_OFFSET;
  const traceDuration = TRACE_DURATION;
  const contactAt = traceAt + motion.scale(traceDuration);
  const isComplete = frame >= contactAt;
  return {
    y,
    color,
    sourceX,
    highlightAt,
    traceAt,
    traceDuration,
    contactAt,
    isComplete,
  };
}
