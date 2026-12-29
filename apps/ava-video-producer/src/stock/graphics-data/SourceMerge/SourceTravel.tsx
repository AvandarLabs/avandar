import { SourceContact } from "./SourceContact";
import { useSourceTravel } from "./useSourceTravel";
import type { ReactNode } from "react";

type Props = {
  index: number;
  numSources: number;
  frame: number;
  color: string;
  showPackets: boolean;
};

/**
 * One source's traveling dot, when packets are on, and the port it leaves
 * behind. `SourceMergeHeading` paints these after every source card and line,
 * so nothing that comes later covers an arrival.
 */
export function SourceTravel({
  index,
  numSources,
  frame,
  color,
  showPackets,
}: Readonly<Props>): ReactNode {
  const { tip, port, contact } = useSourceTravel({ index, numSources, frame });
  return (
    <SourceContact
      {...{ index, frame, color, showPackets, tip, port, contact }}
    />
  );
}
