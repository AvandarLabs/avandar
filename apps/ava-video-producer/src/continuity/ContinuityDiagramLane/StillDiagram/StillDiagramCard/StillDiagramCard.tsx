import { useVideoShapeScales } from "../../../../videoTheme/useVideoShapeScales";
import { VideoCssValues } from "../../../../videoTheme/VideoCssValues/VideoCssValues";
import {
  useVideoProps,
  useVideoTokens,
} from "../../../../videoTheme/videoThemeHelpers";
import { getSolidColor } from "../../../DiagramConnector/DiagramConnectorShared/getSolidColor";
import { getStillFades } from "../../../OverlayMotion/getStillFades";
import { getStillOpacity } from "../../../OverlayMotion/getStillOpacity/getStillOpacity";
import { StillDiagramEdge } from "../StillDiagramEdge/StillDiagramEdge";
import css from "./StillDiagramCard.module.css";
import type { StillDiagramSource } from "../StillDiagram.types";
import type { ComponentProps, ReactNode } from "react";

type Props = {
  /** The card's rectangle, and the frames on which it comes and goes. */
  overlay: StillDiagramSource["overlay"];
  frame: number;
  /** The edge's line. Leave it out for a hairline in the text color. */
  edge?: ComponentProps<typeof StillDiagramEdge>["ink"];
  children: ReactNode;
};

/**
 * The card a `StillDiagram` or its `ResultTile` stands on, which fades in and
 * out in its place.
 */
export function StillDiagramCard({
  overlay,
  frame,
  edge,
  children,
}: Readonly<Props>): ReactNode {
  const { color, corner, sketch } = useVideoTokens();
  const scales = useVideoShapeScales();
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
        background: getSolidColor(color.ground),
        borderRadius:
          sketch.box.roughness > 0 ? 0 : scales.corner(corner.label),
        filter: VideoCssValues.makeDropShadowFilterFromElevation(elevation),
        opacity: getStillOpacity({
          frame,
          at,
          until,
          ...getStillFades(overlay),
        }),
      }}
    >
      <StillDiagramEdge
        width={target.width}
        height={target.height}
        ink={edge}
      />
      {children}
    </div>
  );
}
