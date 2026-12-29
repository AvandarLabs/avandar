import { getStockDisplayCopyFromDescriptor } from "../../copy/getStockDisplayCopyFromDescriptor/getStockDisplayCopyFromDescriptor";
import { Arrive } from "../../graphics-common/Arrive/Arrive";
import { Text } from "../../graphics-common/Text";
import { LEGACY_DISPLAY_COPY } from "../../presets/legacy/legacyDisplayCopy";
import { MergeConfirmRing } from "./MergeConfirmRing";
import { MergeHubShape } from "./MergeHubShape";
import { MERGE } from "./SourceMerge.constants";
import { useMergeLabel } from "./useMergeLabel";
import type { ReactNode } from "react";

type Props = Readonly<{
  frame: number;
  accent: string;
}>;
const MERGE_NODE_COPY_FIT = {
  slotId: "displayCopy.merge",
  fieldPath: ["displayCopy", "merge"],
} as const;

/** The node where every source edge meets, with its glyph and label. */
export function MergeNode({ frame, accent }: Props): ReactNode {
  const label = getStockDisplayCopyFromDescriptor({
    descriptor: LEGACY_DISPLAY_COPY["source-merge"].merge,
  });
  const { y, fontSize } = useMergeLabel(label);
  return (
    <Arrive frame={frame} at={24}>
      <MergeConfirmRing frame={frame} accent={accent} />
      <MergeHubShape accent={accent} />
      <Text
        role="note"
        x={MERGE.x}
        y={y}
        fittedSize={fontSize}
        anchor="middle"
        fit={MERGE_NODE_COPY_FIT}
      >
        {label}
      </Text>
    </Arrive>
  );
}
