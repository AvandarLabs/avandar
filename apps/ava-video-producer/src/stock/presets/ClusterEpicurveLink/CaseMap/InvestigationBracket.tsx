import { CueFadeIn } from "../../../primitives/CueFadeIn/CueFadeIn";
import { BracketShape } from "../BracketShape";
import { CLUSTER_CUES } from "../clusterCues.constants";
import type { Edges } from "../clusterScene/bracketBoxHelpers";
import type { ReactNode } from "react";

type Props = { edges: Edges; frame: number; accent: string };

const REACH = 10;

/** The bracket around the cases of the investigation, and only those. */
export function InvestigationBracket({
  frame,
  ...bracket
}: Readonly<Props>): ReactNode {
  return (
    <CueFadeIn
      frame={frame}
      cue={CLUSTER_CUES.bracket}
      last={CLUSTER_CUES.stand}
      step="reveal"
      data-investigation-bracket=""
    >
      <BracketShape {...bracket} reach={REACH} />
    </CueFadeIn>
  );
}
