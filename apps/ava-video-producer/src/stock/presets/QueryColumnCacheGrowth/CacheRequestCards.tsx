import { CacheRequestCard } from "./CacheRequestCard";
import type { Input } from "./QueryColumnCacheGrowth.schema";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  frame: number;
  accent: string;
};
/**
 * Two authored request cards retain their labels through the coverage checks.
 */
export function CacheRequestCards({
  input,
  frame,
  accent,
}: Readonly<Props>): ReactNode {
  return (
    <g>
      {input.requests.map((request, index) => {
        return (
          <CacheRequestCard
            // react-doctor-disable-next-line no-array-index-as-key
            key={index}
            request={request}
            index={index}
            frame={frame}
            accent={accent}
          />
        );
      })}
    </g>
  );
}
