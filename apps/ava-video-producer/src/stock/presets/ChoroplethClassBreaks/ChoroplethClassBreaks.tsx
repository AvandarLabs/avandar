import { interpolateFiniteRange } from "../../numeric/interpolateFiniteRange/interpolateFiniteRange";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { GeospatialLabels } from "../geospatial/GeospatialLabels";
import { ClassLegends } from "./ClassLegends";
import { ClassRuler } from "./ClassRuler";
import { ClassTextSlots } from "./ClassTextSlots";
import { useClassTextSlots } from "./ClassTextSlotsContext";
import { ClassZone } from "./ClassZone/ClassZone";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./ChoroplethClassBreaks.schema";
import type { ReactNode } from "react";

type Props = GraphicProps & { input: Input };

const SCENE_FADE_AT = 0;

const BREAK_AT = 51;

const BREAK_FRAMES = 59;

/** Moving authored thresholds recolor fixed schematic observations. */
export function ChoroplethClassBreaks({
  frame,
  input,
  accent,
}: Readonly<Props>): ReactNode {
  return (
    <ClassTextSlots input={input}>
      <ClassDrawing frame={frame} input={input} accent={accent} />
    </ClassTextSlots>
  );
}
function ClassDrawing({
  frame,
  input,
  accent,
}: Readonly<Omit<Props, "id">>): ReactNode {
  const slots = useClassTextSlots();
  const motion = GraphicThemeHooks.useGraphicMotion();
  const threshold = interpolateFiniteRange({
    from: input.schemes[0].breaks[1],
    to: input.schemes[1].breaks[1],
    progress: motion.ramp(
      frame,
      BREAK_AT,
      motion.scale(BREAK_FRAMES),
      motion.travel.easing,
    ),
  });
  return (
    <g opacity={motion.reveal(frame, SCENE_FADE_AT)}>
      <GeospatialLabels
        slots={slots}
        ids={["copy.context", "copy.before", "copy.after"]}
      />
      {input.zones.map((zone, index) => {
        return (
          <ClassZone
            key={zone.id}
            {...{ zone, index, threshold, frame, accent }}
            noDataLabel={input.noDataLabel}
          />
        );
      })}
      <ClassLegends {...{ input, accent }} />
      <ClassRuler {...{ input, threshold }} />
    </g>
  );
}
