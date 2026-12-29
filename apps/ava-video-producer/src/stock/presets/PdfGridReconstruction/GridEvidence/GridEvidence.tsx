import { SetupFadeIn } from "../SetupFadeIn";
import { RuledGridEvidence } from "./RuledGridEvidence";
import { TaggedGridEvidence } from "./TaggedGridEvidence";
import { WhitespaceGridEvidence } from "./WhitespaceGridEvidence";
import type { EvidenceProps } from "./useGridEvidence";
import type { ReactNode } from "react";

const EVIDENCE = {
  "ruling-lines": RuledGridEvidence,
  "tagged-cells": TaggedGridEvidence,
  whitespace: WhitespaceGridEvidence,
};

/** What the page itself shows of its cells. No other kind is drawn. */
export function GridEvidence(props: Readonly<EvidenceProps>): ReactNode {
  const Evidence = EVIDENCE[props.input.signal];
  return (
    <SetupFadeIn frame={props.frame}>
      <Evidence {...props} />
    </SetupFadeIn>
  );
}
