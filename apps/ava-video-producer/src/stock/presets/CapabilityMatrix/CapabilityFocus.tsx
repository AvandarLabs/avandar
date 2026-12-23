import { Motion } from "../../../motion";
import { SketchedShape } from "../../primitives/SketchedShape";
import { StockRect } from "../../primitives/StockRect";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import {
  CAPABILITY_FOCUS_CORNER,
  getCapabilityColumnFocusBox,
} from "./getCapabilityColumnFocusBox";
import type { VideoFontId } from "../../../videoTheme/videoFontRegistry/VideoFonts";
import type { Input } from "./CapabilityMatrix.schema";
import type { ReactNode } from "react";

type CapabilityFocusBounds = {
  x: number;
  y: number;
  width: number;
  height: number;
};
type CapabilityFocusGeometry = {
  focus: number;
  y: number;
  bounds: CapabilityFocusBounds;
};

type Props = {
  frame: number;
  input: Input;
  accent: string;
};
/** Frames the scanning rule takes to cross every row. */
const SCAN_FRAMES = 72;
/** The collapsed height a focused row opens from. */
const COLLAPSED_ROW_HEIGHT = 2;

type GetCapabilityFocusGeometryOptions = {
  frame: number;
  input: Input;
  scales: ReturnType<typeof GraphicThemeHooks.useGraphicShapeScales>;
  motion: ReturnType<typeof GraphicThemeHooks.useGraphicMotion>;
  dataFontId: VideoFontId;
};
/** Samples the authored capability focus geometry. */
function _getCapabilityFocusGeometry({
  frame,
  input,
  scales,
  motion,
  dataFontId,
}: Readonly<GetCapabilityFocusGeometryOptions>): CapabilityFocusGeometry {
  const columnWidth = 606 / input.options.length;
  const height = input.capabilities.length * 66;
  const isRow = input.focus.kind === "row";
  const focusIndex = (isRow ? input.capabilities : input.options).findIndex(
    ({ id }) => {
      return id === input.focus.id;
    },
  );
  const focus = motion.reveal(frame, 108);
  const y =
    176 +
    height *
      Motion.ramp({
        frame,
        at: 36,
        dur: motion.scale(SCAN_FRAMES),
        easing: motion.travel.easing,
      });
  const radius = scales.corner(CAPABILITY_FOCUS_CORNER);
  const bounds = isRow
    ? {
        x: 54,
        y: 176 + focusIndex * 66,
        width: 854,
        height: Motion.mix({ t: focus, from: COLLAPSED_ROW_HEIGHT, to: 66 }),
        rx: radius,
      }
    : getCapabilityColumnFocusBox({
        x: 302 + focusIndex * columnWidth,
        width: columnWidth,
        tableHeight: height,
        radius,
        dataFontId,
      });
  return { focus, y, bounds };
}

/** A scanning rule resolves the rows before an authored row or column opens. */
export function CapabilityFocus({
  frame,
  input,
  accent,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const motion = GraphicThemeHooks.useGraphicMotion();
  const { focus, y, bounds } = _getCapabilityFocusGeometry({
    frame,
    input,
    scales,
    motion,
    dataFontId: tokens.text.graphic.data.fontId,
  });
  return (
    <g>
      <SketchedShape
        shape={{ kind: "line", x1: 54, x2: 908, y1: y, y2: y }}
        profile={tokens.sketch.shape}
        stroke={accent}
        strokeWidth={scales.stroke(tokens.stroke.default)}
        opacity={
          Motion.ramp({
            frame,
            at: 36,
            dur: motion.chip,
            easing: motion.reveal.easing,
          }) *
          (1 - focus)
        }
      />
      {input.focus.kind !== "none" ? (
        <StockRect
          data-focus={`${input.focus.kind}:${input.focus.id}`}
          {...bounds}
          fill="none"
          stroke={accent}
          strokeWidth={scales.stroke(tokens.stroke.default)}
          opacity={focus}
        />
      ) : null}
    </g>
  );
}
