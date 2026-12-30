import type { Flap } from "./envelopeGeometryHelpers";
import type { ReactNode } from "react";

type Props = {
  id: string;
  flaps: Readonly<Record<string, Flap>>;
  isClosed: boolean;
  children: ReactNode;
};

/**
 * Shows its content only in the opening the folded flaps leave, so nothing of
 * it shines through a flap in a see-through color. A closed envelope leaves no
 * opening at all.
 */
export function EnvelopeOpening({
  id,
  flaps,
  isClosed,
  children,
}: Readonly<Props>): ReactNode {
  if (isClosed) {
    return (
      <g clipPath={`url(#${id}-closed)`}>
        <clipPath id={`${id}-closed`}>
          <rect width={0} height={0} />
        </clipPath>
        {children}
      </g>
    );
  }
  return Object.entries(flaps)
    .filter(([, { isOverBrief }]) => {
      return isOverBrief;
    })
    .reduce((content, [name, { path }]) => {
      return (
        <g clipPath={`url(#${id}-${name})`}>
          <clipPath id={`${id}-${name}`}>
            <path
              d={`M-1000 -1000 H2000 V2000 H-1000 z ${path}`}
              clipRule="evenodd"
            />
          </clipPath>
          {content}
        </g>
      );
    }, children);
}
