import { UncertaintyCheckedLabel } from "../UncertaintyCheckedLabel";
import type { useUncertaintyAxisPresentation } from "./useUncertaintyAxisPresentation";
import type { ReactNode } from "react";

type Props = Pick<ReturnType<typeof useUncertaintyAxisPresentation>, "tokens">;
/** Render the uncertainty axis maximum. */
export function UncertaintyAxisMaximum(props: Readonly<Props>): ReactNode {
  return (
    <UncertaintyCheckedLabel
      slotId="axis.max"
      color={props.tokens.color.textMuted}
    />
  );
}
