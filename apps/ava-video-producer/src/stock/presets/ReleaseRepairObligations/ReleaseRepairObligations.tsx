import { CueFadeIn } from "../../primitives/CueFadeIn/CueFadeIn";
import { LabelSlots } from "../../primitives/LabelSlots/LabelSlots";
import { HeldBracket } from "./HeldBracket";
import { RegisterHeading } from "./RegisterHeading";
import { ReleaseArtifact } from "./ReleaseArtifact/ReleaseArtifact";
import { ReleaseDispositionLabel } from "./ReleaseDispositionLabel";
import { ReleaseRecipientBay } from "./ReleaseRecipientBay";
import { SETUP_CUE } from "./releaseScheduleHelpers";
import { RegisterLines } from "./RepairRegister/RegisterLines";
import { RepairRegister } from "./RepairRegister/RepairRegister";
import { useReleaseScene } from "./useReleaseScene";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./ReleaseRepairObligations.schema";
import type { ReactNode } from "react";

type Props = GraphicProps & { input: Input };

/**
 * A page may go out although a point on it is open, as long as that point has
 * an owner and a date. A point that blocks it keeps it here.
 */
export function ReleaseRepairObligations({
  input,
  frame,
  accent,
}: Readonly<Props>): ReactNode {
  const { artifact, issueMarks, labels, recipientLabel } = input;
  const scene = useReleaseScene({ frame, input });
  const { artifactX, followUps, isHeld, linesExit, markScale } = scene;
  return (
    <g>
      <ReleaseRecipientBay {...{ recipientLabel, frame, accent }} />
      <CueFadeIn frame={frame} {...SETUP_CUE}>
        <RegisterHeading text={labels.register} />
      </CueFadeIn>
      <ReleaseArtifact
        pageWords={scene.pageWords}
        {...{ artifact, issueMarks, artifactX, markScale, frame, accent }}
      />
      <RepairRegister
        {...{ followUps, markScale, issueMarks, frame, accent }}
      />
      <RegisterLines
        {...{ followUps, artifactX, linesExit, issueMarks, frame, accent }}
      />
      {isHeld ? <HeldBracket frame={frame} /> : undefined}
      <ReleaseDispositionLabel {...{ isHeld, followUps, labels, frame }} />
      <LabelSlots
        labels={[[labels.example, 60, 594, 840, 12, 1]]}
        fits={[{ slotId: "labels.example", fieldPath: ["labels", "example"] }]}
      />
    </g>
  );
}
