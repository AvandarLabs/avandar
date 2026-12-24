import { toRgba } from "@mantine/core";
import { useVideoMotion } from "../../../videoTheme/useVideoMotion";
import { useVideoShapeScales } from "../../../videoTheme/useVideoShapeScales";
import { VideoCssValues } from "../../../videoTheme/VideoCssValues/VideoCssValues";
import {
  useVideoProps,
  useVideoTokens,
} from "../../../videoTheme/videoThemeHelpers";
import { getStillFades } from "../../OverlayMotion/getStillFades";
import { getStillOpacity } from "../../OverlayMotion/getStillOpacity";
import css from "./StillDiagram.module.css";
import { StillDiagramEdge } from "./StillDiagramEdge";
import type { StillDiagramSource } from "./StillDiagram.types";
import type { ReactNode } from "react";

type Props = {
  overlay: StillDiagramSource["overlay"];
  frame: number;
  children: ReactNode;
};

/** A theme color as it is with nothing shining through. */
function _getSolidColor(color: string): string {
  const { r, g, b } = toRgba(color);
  return `rgb(${r}, ${g}, ${b})`;
}

/** The card a `StillDiagram` stands on, which fades in and out in its place. */
export function StillDiagramCard({
  overlay,
  frame,
  children,
}: Readonly<Props>): ReactNode {
  const { color, corner, sketch } = useVideoTokens();
  const scales = useVideoShapeScales();
  const { reveal } = useVideoMotion();
  const { elevation } = useVideoProps({ name: "FloatingDiagram", props: {} });
  const { at, until, target } = overlay;
  return (
    <div
      className={css.stillDiagram}
      style={{
        left: target.x,
        top: target.y,
        width: target.width,
        height: target.height,
        // The interface under the card must not show through its words.
        background: _getSolidColor(color.ground),
        borderRadius:
          sketch.box.roughness > 0 ? 0 : scales.corner(corner.label),
        filter: VideoCssValues.makeDropShadowFilterFromElevation(elevation),
        opacity: getStillOpacity({
          frame,
          at,
          until,
          ...getStillFades(overlay),
          easing: reveal.easing,
        }),
      }}
    >
      <StillDiagramEdge width={target.width} height={target.height} />
      {children}
    </div>
  );
}
