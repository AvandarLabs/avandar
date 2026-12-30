import { CueFadeIn } from "../../../primitives/CueFadeIn/CueFadeIn";
import { audienceMessages } from "../PublicationSnapshotSlice.controls";
import { SNAPSHOT_CUES } from "../snapshotCues.constants";
import { SnapshotLabel } from "../SnapshotLabel";
import { SNAPSHOT_CARD } from "../snapshotLayoutHelpers";
import { usePublishedSnapshotBox } from "../usePublishedSnapshotBox";
import type { Input } from "../PublicationSnapshotSlice.schema";
import type { ReactNode } from "react";

type Props = { input: Input; frame: number };

/** The first baselines of the three lines, and where their room ends. */
const LINES = {
  label: { y: 115, bottom: 122 },
  revision: { y: 137, bottom: 142 },
  audience: { y: 155, bottom: 160 },
};

/** What the published copy is, which revision of it, and who it is for. */
export function SnapshotCardHead({ input, frame }: Readonly<Props>): ReactNode {
  const { label, revision, audience } = input.publication;
  const container = usePublishedSnapshotBox(input);
  const { left, width, inset } = SNAPSHOT_CARD;
  const line = { x: left + inset, width: width - 2 * inset, container };
  const { publish, publishEnd } = SNAPSHOT_CUES;
  return (
    <CueFadeIn
      data-revision={revision}
      data-audience={audience}
      frame={frame}
      cue={publish}
      last={publishEnd}
      step="reveal"
    >
      <SnapshotLabel
        {...{ ...line, ...LINES.label }}
        text={label}
        size={{ step: "md", usual: 14 }}
        maxLines={2}
        fieldPath={["publication", "label"]}
      />
      <SnapshotLabel
        {...{ ...line, ...LINES.revision }}
        text={revision}
        size={{ step: "xs", usual: 14 }}
        maxLines={2}
        fieldPath={["publication", "revision"]}
      />
      <SnapshotLabel
        {...{ ...line, ...LINES.audience }}
        text={audienceMessages[audience].message}
        size={{ step: "3xs", usual: 12 }}
        maxLines={1}
        fieldPath={["publication", "audience"]}
      />
    </CueFadeIn>
  );
}
