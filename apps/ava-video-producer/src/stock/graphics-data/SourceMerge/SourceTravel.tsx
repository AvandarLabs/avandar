import { SourceContact } from "./SourceContact";
import { useSourceTravel } from "./useSourceTravel";
import type { ReactNode } from "react";

type Props = Readonly<{
  index: number;
  count: number;
  frame: number;
  color: string;
  showPackets: boolean;
}>;

/**
 * One source's traveling dot, when packets are on, and the port it leaves
 * behind. `SourceMergeHeading` paints these after every source card and line,
 * so nothing that comes later covers an arrival.
 */
export function SourceTravel({
  index,
  count,
  frame,
  color,
  showPackets,
}: Props): ReactNode {
  const { tip, port, contact } = useSourceTravel({ index, count, frame });
  return (
    <SourceContact
      {...{ index, frame, color, showPackets, tip, port, contact }}
    />
  );
}
