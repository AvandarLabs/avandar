import { SketchedShape } from "../../primitives/SketchedShape";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { SceneText } from "./SceneText";
import { CLASSROOM, SUPPORT_ROOM } from "./useRoomTextContainer";
import type { Input } from "./TeacherLearningCover.schema";
import type { ReactNode } from "react";

type Props = { input: Input };
/** Draws the scene's LearningRooms group with fixed authored geometry. */
export function LearningRooms({ input }: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  return (
    <>
      <SceneText
        text={input.roomLabels.classroom}
        fieldPath={["roomLabels", "classroom"]}
        anchor="middle"
        slot={[305, 57, 440, 18, 2]}
      />
      <SceneText
        text={input.roomLabels.supportSpace}
        fieldPath={["roomLabels", "supportSpace"]}
        anchor="middle"
        slot={[750, 57, 340, 18, 3]}
      />
      <g data-classroom-outline="true">
        <SketchedShape
          shape={{
            kind: "path",
            d: `M${CLASSROOM.left} 210 V${CLASSROOM.top} H${CLASSROOM.right} V210 M${CLASSROOM.right} 305 V${CLASSROOM.bottom} H${CLASSROOM.left} V305`,
          }}
          profile={tokens.sketch.shape}
          fill="none"
          stroke={tokens.color.line}
          strokeWidth={scales.stroke(tokens.stroke.default)}
        />
      </g>
      <SketchedShape
        shape={{
          kind: "path",
          d: `M${SUPPORT_ROOM.left} 210 V${SUPPORT_ROOM.top} H${SUPPORT_ROOM.right} V${SUPPORT_ROOM.bottom} H${SUPPORT_ROOM.left} V305`,
        }}
        profile={tokens.sketch.shape}
        fill="none"
        stroke={tokens.color.line}
        strokeWidth={scales.stroke(tokens.stroke.default)}
      />
    </>
  );
}
