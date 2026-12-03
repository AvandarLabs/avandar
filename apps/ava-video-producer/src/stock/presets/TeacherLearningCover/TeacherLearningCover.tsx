import { SketchedShape } from "../../primitives/SketchedShape";
import { StockTextSlotsContext } from "../../primitives/StockTextSlotsContext";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { ClassroomLearners } from "./ClassroomLearners";
import { CoverStaff } from "./CoverStaff/CoverStaff";
import { getCoverPositionsFromFrame } from "./getCoverPositionsFromFrame";
import { getTeacherLearningCoverTextSlots } from "./getTeacherLearningCoverTextSlots/getTeacherLearningCoverTextSlots";
import { LearningRooms } from "./LearningRooms";
import { MentorBoard } from "./MentorBoard";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./TeacherLearningCover.schema";
import type { ReactNode } from "react";

const STAFF_ROLES = ["teacher", "cover", "mentor"] as const;

type Props = GraphicProps & { input: Input };
/** Keeps the fixed class physically attended across both teacher handoffs. */
export function TeacherLearningCover(props: Readonly<Props>): ReactNode {
  const { frame, input, accent } = props;
  const theme = GraphicThemeHooks.useGraphicTheme();
  const motion = GraphicThemeHooks.useGraphicMotion();
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const slots = getTeacherLearningCoverTextSlots({ input, theme });
  const positions = getCoverPositionsFromFrame({ frame, motion });
  const respX =
    frame >= 42 && frame < 124 ? positions.coverX : positions.teacherX;
  return (
    <StockTextSlotsContext.Provider value={slots}>
      <g>
        <LearningRooms />
        {STAFF_ROLES.map((role) => {
          return (
            <CoverStaff
              key={role}
              role={role}
              person={input.staff[role]}
              x={positions[`${role}X`]}
              frame={frame}
              mode={input.session.mode}
              accent={accent}
            />
          );
        })}
        <ClassroomLearners input={input} />
        {input.showClassroomResponsibility ? (
          <g data-responsibility="true">
            <SketchedShape
              shape={{ kind: "path", d: `M${respX} 282 V299 H305 V307` }}
              profile={tokens.sketch.shape}
              fill="none"
              stroke={accent}
              strokeWidth={scales.stroke(tokens.stroke.default)}
            />
          </g>
        ) : undefined}
        <MentorBoard input={input} frame={frame} />
      </g>
    </StockTextSlotsContext.Provider>
  );
}
