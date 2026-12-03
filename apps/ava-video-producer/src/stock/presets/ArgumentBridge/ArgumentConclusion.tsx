import { Motion } from "../../../motion";
import { FitText } from "../../primitives/FitText/FitText";
import { getFitTextSizeFromSlot } from "../../primitives/FitText/getFitTextSizeFromSlot";
import { SketchedShape } from "../../primitives/SketchedShape";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { CONCLUSION_GEOMETRY } from "./argumentShape";
import { useArgumentTextSlot } from "./ArgumentTextSlotsContext";
import type { Props } from "./ArgumentBridge";
import type { ReactNode } from "react";
/** Frames the conclusion takes to rise into place. */
const RISE_FRAMES = 24;
/** The authored conclusion rises above the completed support deck. */
export function ArgumentConclusion({ frame }: Readonly<Props>): ReactNode {
  const slot = useArgumentTextSlot("conclusion");
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const motion = GraphicThemeHooks.useGraphicMotion();
  const conclusion = Motion.ramp({
    frame,
    at: 84,
    dur: motion.scale(RISE_FRAMES),
    easing: motion.travel.easing,
  });
  return (
    <>
      <g
        data-conclusion="true"
        opacity={conclusion}
        transform={`translate(0 ${Motion.mix({
          t: conclusion,
          from: CONCLUSION_GEOMETRY.rise,
          to: 0,
        })})`}
      >
        <FitText
          {...slot}
          slotContext={slot}
          fontSize={getFitTextSizeFromSlot(slot)}
        />
        <SketchedShape
          shape={{ kind: "path", d: CONCLUSION_GEOMETRY.path }}
          profile={tokens.sketch.shape}
          stroke={tokens.color.line}
          fill="none"
        />
      </g>
    </>
  );
}
