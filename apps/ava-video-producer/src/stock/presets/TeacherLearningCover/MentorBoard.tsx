import { MentorPrompt } from "./MentorPrompt";
import { SceneText } from "./SceneText";
import { SUPPORT_ROOM, useRoomTextContainer } from "./useRoomTextContainer";
import type { Input } from "./TeacherLearningCover.schema";
import type { ReactNode } from "react";

type Props = { input: Input; frame: number };
/** Draws the scene's MentorBoard group with fixed authored geometry. */
export function MentorBoard({ input, frame }: Readonly<Props>): ReactNode {
  const phaseField = frame < 48 ? "cover" : frame < 104 ? "support" : "return";
  const phase = input.phaseLabels[phaseField];
  const room = useRoomTextContainer(SUPPORT_ROOM);
  return (
    <>
      <MentorPrompt input={input} />
      <SceneText
        text={input.session.label}
        container={room}
        fieldPath={["session", "label"]}
        anchor="middle"
        slot={[750, 450, 320, 14, 3]}
      />
      <SceneText
        text={phase}
        container={room}
        fieldPath={["phaseLabels", phaseField]}
        anchor="middle"
        slot={[750, 510, 320, 14, 3]}
      />
      <SceneText
        text={input.caption}
        fieldPath={["caption"]}
        anchor="middle"
        slot={[480, 580, 850, 14, 1]}
      />
    </>
  );
}
