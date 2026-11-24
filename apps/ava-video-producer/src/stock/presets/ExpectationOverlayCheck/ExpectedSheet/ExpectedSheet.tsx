import { Motion } from "../../../../motion";
import { LiteralDataText } from "../../../primitives/LiteralDataText/LiteralDataText";
import { SketchedShape } from "../../../primitives/SketchedShape";
import { useStockRawTextSlot } from "../../../primitives/useStockRawTextSlot";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import {
  ExpectationGeometry,
  getExpectationSheetPose,
  buildExpectationSheetLinks,
} from "../ExpectationGeometry";
import { HingedSheet } from "./HingedSheet";
import type { VideoMotion } from "../../../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import type { Input } from "../ExpectationOverlayCheck.schema";
import type { ReactNode } from "react";

type Props = {
  frame: number;
  y: number;
  input: Input;
  item: Input["tests"][number];
  index: number;
  state: string;
  accent: string;
};
/** Frames the expected sheet takes to register over the observed slot. */
const REGISTER_FRAMES = 45;
/** Frames a mismatching sheet takes to lift away from its slot. */
const SEPARATE_FRAMES = 19;
function _getSheetGeometry({
  frame,
  y,
  input,
  state,
  motion,
}: Readonly<
  Pick<Props, "frame" | "y" | "input" | "state"> & {
    motion: VideoMotion;
  }
>) {
  const registration = Motion.ramp({
    frame,
    at: 43,
    dur: motion.scale(REGISTER_FRAMES),
    easing: motion.travel.easing,
  });
  const separation = Motion.ramp({
    frame,
    at: 89,
    dur: motion.scale(SEPARATE_FRAMES),
    easing: motion.travel.easing,
  });
  return {
    registration,
    ...getExpectationSheetPose({ y, input, state, registration, separation }),
  };
}
/** The upper edge stays fixed during a hinge, then the sheets register. */
export function ExpectedSheet({
  frame,
  y,
  input,
  item,
  index,
  state,
  accent,
}: Readonly<Props>): ReactNode {
  const slot = useStockRawTextSlot(`tests.${index}.expected`);
  const motion = GraphicThemeHooks.useGraphicMotion();
  const { registration, top, scale } = _getSheetGeometry({
    frame,
    y,
    input,
    state,
    motion,
  });
  return (
    <g>
      <g
        data-expected-sheet={item.id}
        transform={`translate(${ExpectationGeometry.sheet.x} ${top})`}
      >
        <HingedSheet
          isHinge={input.sheetMotion === "hinge"}
          scale={scale}
          accent={accent}
        />
        <g opacity={input.sheetMotion === "hinge" ? registration : 1}>
          <LiteralDataText
            value={item.expected}
            x={slot.x}
            y={slot.y}
            color={accent}
            slotContext={slot}
          />
        </g>
      </g>
      <ExpectedSheetLinks y={y} top={top} />
    </g>
  );
}

function ExpectedSheetLinks({
  y,
  top,
}: Readonly<{ y: number; top: number }>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  return (
    <SketchedShape
      shape={{
        kind: "path",
        d: buildExpectationSheetLinks(y, top),
      }}
      profile={tokens.sketch.shape}
      stroke={tokens.color.line}
      fill="none"
    />
  );
}
