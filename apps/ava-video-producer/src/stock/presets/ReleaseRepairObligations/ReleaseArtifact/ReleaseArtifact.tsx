import { CueFadeIn } from "../../../primitives/CueFadeIn/CueFadeIn";
import { SETUP_CUE } from "../releaseScheduleHelpers";
import { AttachedReleaseIssue } from "./AttachedReleaseIssue";
import { PageText } from "./PageText";
import { ReleaseArtifactSurface } from "./ReleaseArtifactSurface";
import type { Input } from "../ReleaseRepairObligations.schema";
import type { ReleaseScene } from "../useReleaseScene";
import type { ReactNode } from "react";

type Props = Pick<ReleaseScene, "artifactX" | "pageWords" | "markScale"> &
  Pick<Input, "artifact" | "issueMarks"> & {
    frame: number;
    accent: string;
  };

/**
 * The page, which stands there from the start, with everything known about it.
 * That stays on it on its way.
 */
export function ReleaseArtifact({
  artifact,
  issueMarks,
  artifactX,
  pageWords,
  markScale,
  frame,
  accent,
}: Readonly<Props>): ReactNode {
  return (
    <>
      <ReleaseArtifactSurface
        kind={artifact.kind}
        x={artifactX}
        accent={accent}
      />
      <CueFadeIn frame={frame} {...SETUP_CUE}>
        {pageWords.map((words) => {
          const { row, fit } = words;
          return row ? (
            <AttachedReleaseIssue
              key={fit.slotId}
              {...{ row, words, artifactX, markScale, issueMarks, accent }}
            />
          ) : (
            <PageText key={fit.slotId} {...{ words, artifactX }} />
          );
        })}
      </CueFadeIn>
    </>
  );
}
