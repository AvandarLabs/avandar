import { SketchedShape } from "../../primitives/SketchedShape";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { CoverCheckedLabel } from "./CoverCheckedLabel";
import type { ReactNode } from "react";

/** Draws the scene's LearningRooms group with fixed authored geometry. */
export function LearningRooms(): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  return (
    <>
      <CoverCheckedLabel slotId="roomLabels.classroom" />
      <CoverCheckedLabel slotId="roomLabels.supportSpace" />
      <g data-classroom-outline="true">
        <SketchedShape
          shape={{
            kind: "path",
            d: "M90 210 V200 H530 V210 M530 305 V548 H90 V305",
          }}
          profile={tokens.sketch.shape}
          fill="none"
          stroke={tokens.color.line}
          strokeWidth={scales.stroke(tokens.stroke.default)}
        />
      </g>
      <SketchedShape
        shape={{ kind: "path", d: "M570 210 V200 H930 V548 H570 V305" }}
        profile={tokens.sketch.shape}
        fill="none"
        stroke={tokens.color.line}
        strokeWidth={scales.stroke(tokens.stroke.default)}
      />
    </>
  );
}
