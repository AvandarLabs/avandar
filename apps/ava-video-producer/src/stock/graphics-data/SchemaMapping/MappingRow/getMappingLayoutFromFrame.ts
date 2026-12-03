import { Motion } from "../../../../motion";
import { getSchemaMappingRowY } from "../../../presets/SchemaMapping/getSchemaMappingRowSlots";
import { LINK_CUE, LINK_STEP, PANEL_WIDTH } from "../SchemaMapping.constants";
import type {
  GetMappingRowYStateOptions,
  GetMappingRowYStateResult,
} from "./MappingRow.types";

/** Supplies MappingRow with frame-specific rendering geometry or progress. */
export function getMappingLayoutFromFrame({
  index,
  frame,
  accent,
  left,
  tokens,
  motion,
}: Readonly<GetMappingRowYStateOptions>): GetMappingRowYStateResult {
  const y = getSchemaMappingRowY(index);
  const color = index % 2 ? tokens.color.accentAlt : accent;
  const sourceX = left + PANEL_WIDTH;
  const cue = LINK_CUE + index * LINK_STEP;
  const t = Motion.ramp({
    frame,
    at: cue,
    dur: motion.hero,
    easing: motion.entrance.easing,
  });
  const field = { y, color };
  return { y, color, sourceX, cue, t, field };
}
