import { SnapshotLabel } from "./SnapshotLabel";
import { SNAPSHOT_CARD, SNAPSHOT_TABLES } from "./snapshotLayoutHelpers";
import type { Input } from "./PublicationSnapshotSlice.schema";
import type { ReactNode } from "react";

/** The room of the three headings over the tables. */
const CONTEXT = { x: 32, y: 38, width: 892, bottom: 56, maxLines: 2 };
const NAME = { y: 68, bottom: 88, maxLines: 3 };

/** What the example is about, and what the source and the copy are called. */
export function SnapshotHeadings({
  copy,
}: Readonly<Pick<Input, "copy">>): ReactNode {
  const { source } = SNAPSHOT_TABLES;
  return (
    <>
      <SnapshotLabel
        {...CONTEXT}
        text={copy.context}
        size={{ step: "xl", usual: 18 }}
        fieldPath={["copy", "context"]}
      />
      <SnapshotLabel
        {...{ ...NAME, x: source.left, width: source.width }}
        text={copy.source}
        size={{ step: "xs", usual: 12 }}
        fieldPath={["copy", "source"]}
      />
      <SnapshotLabel
        {...{ ...NAME, x: SNAPSHOT_CARD.left, width: SNAPSHOT_CARD.width }}
        text={copy.result}
        size={{ step: "xs", usual: 12 }}
        fieldPath={["copy", "result"]}
      />
    </>
  );
}
