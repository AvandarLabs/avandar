import { CueFadeIn } from "../../../primitives/CueFadeIn/CueFadeIn";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { CLASS_BREAK_CUES } from "../classBreakCues.constants";
import { getZoneClass } from "../getZoneClass";
import { ClassZone } from "./ClassZone";
import { useZoneValueType } from "./useZoneValueType";
import type { Input } from "../ChoroplethClassBreaks.schema";
import type { ClassBreak } from "../useClassBreak";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  frame: number;
  accent: string;
  classBreak: ClassBreak;
};

/** All zones, one after the other, each in its place from the start. */
export function ClassZones({
  input,
  frame,
  accent,
  classBreak,
}: Readonly<Props>): ReactNode {
  const { stagger } = GraphicThemeHooks.useGraphicMotion();
  const valueType = useZoneValueType(input.zones);
  const { scene, zoneLast, sceneEnd } = CLASS_BREAK_CUES;
  return input.zones.map((zone, index) => {
    const category = getZoneClass({ ...zone, ...classBreak });
    // Without a tempo the pause may be endless.
    const cue = Math.min(zoneLast, scene + (index * stagger.list || 0));
    return (
      <CueFadeIn
        key={zone.id}
        {...{ frame, cue }}
        last={sceneEnd}
        step="entrance"
        data-zone={zone.id}
        data-value={zone.value ?? "null"}
        data-class={category}
      >
        <ClassZone
          {...{ input, index, category, accent, classBreak, valueType }}
        />
      </CueFadeIn>
    );
  });
}
