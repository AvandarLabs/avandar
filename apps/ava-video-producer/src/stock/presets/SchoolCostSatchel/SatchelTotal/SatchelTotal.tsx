import { SatchelTotalBrace } from "./SatchelTotalBrace";
import { SatchelTotalLine } from "./SatchelTotalLine";
import type { SatchelTotalProps } from "./SatchelTotal.types";
import type { ReactNode } from "react";

/** Draws the sum brace and listed total from the presentation schedule. */
export function SatchelTotal({
  presentation,
}: Readonly<SatchelTotalProps>): ReactNode {
  return (
    <>
      <SatchelTotalBrace presentation={presentation} />
      <SatchelTotalLine presentation={presentation} />
    </>
  );
}
