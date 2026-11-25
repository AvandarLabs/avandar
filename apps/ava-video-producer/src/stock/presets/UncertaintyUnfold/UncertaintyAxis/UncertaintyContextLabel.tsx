import { UncertaintyCheckedLabel } from "../UncertaintyCheckedLabel";
import type { useUncertaintyAxisPresentation } from "./useUncertaintyAxisPresentation";
import type { ReactNode } from "react";

type Props = Pick<ReturnType<typeof useUncertaintyAxisPresentation>, "tokens">;
/** Render the uncertainty context label. */
export function UncertaintyContextLabel(props: Readonly<Props>): ReactNode {
  return (
    <UncertaintyCheckedLabel
      slotId="contextLabel"
      color={props.tokens.color.textMuted}
    />
  );
}
