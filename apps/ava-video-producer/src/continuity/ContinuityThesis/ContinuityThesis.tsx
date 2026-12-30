import { PlacedThesis } from "./PlacedThesis/PlacedThesis";
import { StaggeredThesis } from "./StaggeredThesis/StaggeredThesis";
import type { ContinuityBeat } from "../continuitySchema/continuitySchema";
import type { ReactNode } from "react";

type Props = {
  content: Extract<
    ContinuityBeat["content"],
    {
      kind: "thesis";
    }
  >;
  frame: number;
  accent: string;
};
/** Whether a statement sets one of its options, which place it by its rows. */
function _isPlaced({
  settled,
  leads,
  underline,
}: Readonly<Props["content"]>): boolean {
  return Boolean(settled || leads || underline);
}

/** A statement and its takeaway, which one teaching underline points out. */
export function ContinuityThesis(props: Readonly<Props>): ReactNode {
  return _isPlaced(props.content) ? (
    <PlacedThesis {...props} />
  ) : (
    <StaggeredThesis {...props} />
  );
}
