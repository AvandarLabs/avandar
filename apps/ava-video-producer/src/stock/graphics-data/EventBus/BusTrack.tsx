import { Eyebrow } from "../../graphics-common/Eyebrow";
import { SteadyRect } from "../../primitives/SteadyShape/SteadyRect";
import { SteadyShape } from "../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { BUS_CORNER, BUS_FILL_ALPHA, CAPSULE } from "./EventBus.constants";
import { useBusEntrance } from "./useBusEntrance";
import { useBusLines } from "./useBusLines";
import type { ReactNode } from "react";

type Props = Readonly<{ frame: number; heading: string; accent: string }>;

/** The shared bus with its heading, still from the frame it has arrived on. */
export function BusTrack({ frame, heading, accent }: Props): ReactNode {
  const { atomic } = GraphicThemeHooks.useGraphicTheme();
  const { alpha, sketch } = GraphicThemeHooks.useGraphicTokens();
  const shapes = GraphicThemeHooks.useGraphicShapeScales();
  const { capsuleStroke, lineWidth } = useBusLines();
  const { opacity } = useBusEntrance({ frame });
  return (
    <g opacity={opacity}>
      <Eyebrow
        fit={{
          slotId: "heading",
          fieldPath: ["heading"],
          width: 650,
          classicReference: { fontId: "arial", fontSize: 14 },
        }}
      >
        {heading}
      </Eyebrow>
      <SteadyRect
        {...CAPSULE}
        rx={shapes.corner(BUS_CORNER)}
        fill={accent}
        fillOpacity={shapes.wash(BUS_FILL_ALPHA)}
        stroke={accent}
        strokeOpacity={atomic.opacity["35"]}
        strokeWidth={capsuleStroke}
        data-bus-capsule="true"
      />
      <SteadyShape
        shape={{ kind: "path", d: "M165 306 H794" }}
        profile={sketch.shape}
        stroke={accent}
        strokeOpacity={alpha.dimmed}
        strokeWidth={lineWidth}
      />
    </g>
  );
}
