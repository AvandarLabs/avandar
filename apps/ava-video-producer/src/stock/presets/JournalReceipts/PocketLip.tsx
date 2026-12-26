import { getPocketFromFoldDirection } from "./getPocketFromFoldDirection";
import type { Input } from "./JournalReceipts.schema";
import type { ReactNode } from "react";

type Props = {
  id: string;
  foldDirection: Input["foldDirection"];
  /** The right end of what comes out of the pocket. */
  right: number;
  children: ReactNode;
};

/** Hides the part of its content that is still behind the pocket's lip. */
export function PocketLip({
  id,
  foldDirection,
  right,
  children,
}: Readonly<Props>): ReactNode {
  const { mouth } = getPocketFromFoldDirection(foldDirection);
  const lipX = mouth.x + mouth.width;
  if (right <= lipX) {
    return children;
  }
  return (
    <g clipPath={`url(#${id})`}>
      <clipPath id={id}>
        <rect x={0} y={0} width={lipX} height={600} />
      </clipPath>
      {children}
    </g>
  );
}
