import { JoinMissingPartner } from "../JoinMissingPartner";
import type { getJoinRowLayoutFromInputAndFrame } from "../getJoinRowLayoutFromInputAndFrame";
import type { getJoinRowVisibility } from "../getJoinRowVisibility";
import type { Input } from "../KeyedRowZipper.schema";
import type { ReactNode } from "react";

type Props = {
  visibility: ReturnType<typeof getJoinRowVisibility>;
  row: Input["leftRows"][number];
  index: number;
  y: ReturnType<typeof getJoinRowLayoutFromInputAndFrame>["y"];
  input: Input;
  progress: ReturnType<typeof getJoinRowLayoutFromInputAndFrame>["progress"];
};

/** Renders the missing-partner placeholder when a left row has no match. */
export function JoinRowMissingPartner({
  visibility,
  row,
  index,
  y,
  input,
  progress,
}: Readonly<Props>): ReactNode {
  return (
    <>
      {visibility.showMissingPartner ? (
        <JoinMissingPartner
          rowKey={row.key}
          index={index}
          y={y}
          label={input.labels.missing}
          progress={progress}
        />
      ) : undefined}
    </>
  );
}
