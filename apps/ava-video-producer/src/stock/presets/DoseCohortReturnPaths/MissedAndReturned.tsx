import { MissedOutline } from "./MissedOutline";
import { ReturnStress } from "./ReturnStress";
import type { ComponentProps, ReactNode } from "react";

type Props = ComponentProps<typeof MissedOutline>;

/** What a row stresses for a while: visits missed, then the way back. */
export function MissedAndReturned(props: Readonly<Props>): ReactNode {
  const { visits: _visits, ...row } = props;
  return (
    <>
      <MissedOutline {...props} />
      <ReturnStress {...row} />
    </>
  );
}
