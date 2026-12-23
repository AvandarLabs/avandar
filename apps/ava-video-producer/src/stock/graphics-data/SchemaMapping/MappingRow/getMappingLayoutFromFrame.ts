import {
  FIRST_ROW_Y,
  HIGHLIGHT_CUE,
  HIGHLIGHT_STEP,
  PANEL_WIDTH,
  ROW_STEP,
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
 * from the same highlight, trace and contact frames.
 */
export function getMappingLayoutFromFrame({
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
  const highlightAt = HIGHLIGHT_CUE + index * HIGHLIGHT_STEP;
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
