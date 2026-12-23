import { Motion } from "../../../../motion";
import { Arrive } from "../../../graphics-common/Arrive/Arrive";
import { DrawPath } from "../../../graphics-common/DrawPath";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { FieldRow } from "../FieldRow";
import {
  COMPLETED_RAIL_FACTOR,
  SOURCE_ROW_CUE,
} from "../SchemaMapping.constants";
import type { SourceMappingFieldData } from "./MappingRow.types";
import type { ReactNode } from "react";

type Props = SourceMappingFieldData;

/** Renders the source mapping field layer for MappingRow. */
export function SourceMappingField(options: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const motion = GraphicThemeHooks.useGraphicMotion();
  const quiet = Motion.ramp({
    frame: options.frame,
    at: options.contactAt,
    dur: motion.scale(options.traceDuration),
    easing: motion.entrance.easing,
  });
  const edgeOpacity =
    options.style.edgeAlpha *
    (1 - (1 - COMPLETED_RAIL_FACTOR) * quiet);
  const portColor =
    options.frame >= options.highlightAt
      ? options.color
      : tokens.color.inactive;
  return (
    <>
      <Arrive frame={options.frame} at={SOURCE_ROW_CUE} index={options.index}>
        <FieldRow
          y={options.y}
          color={portColor}
          index={options.index}
          frame={options.frame}
          at={SOURCE_ROW_CUE}
          x={options.left}
          portX={options.sourceX}
          label={options.row.label}
          isPortFirst={false}
        />
      </Arrive>
      <DrawPath
        curve={{
          from: { x: options.sourceX, y: options.y },
          to: { x: options.right, y: options.y },
        }}
        frame={options.frame}
        at={options.traceAt}
        duration={options.traceDuration}
        color={options.color}
        opacity={edgeOpacity}
      />
    </>
  );
}
